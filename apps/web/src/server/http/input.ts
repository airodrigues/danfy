import { DanfyError } from "@danfy/core";
import { OpcoesGeracaoSchema, type Situacao } from "./contract";

export type Entrada = {
  xml: Uint8Array;
  eventoXml?: Uint8Array;
  situacao?: Situacao;
  canhoto?: boolean;
  turnstileToken?: string;
};

const FOLGA_ENVELOPE = 64 * 1024;

const entradaInvalida = (): DanfyError => new DanfyError("XML_MALFORMADO", { motivo: "ENTRADA" });
const grande = (maxBytes: number): DanfyError => new DanfyError("ARQUIVO_GRANDE", { maxBytes });

// Lê o corpo por stream contando bytes; aborta (cancelando o stream) ao passar do limite.
async function lerCorpo(req: Request, limite: number, maxBytes: number): Promise<Uint8Array> {
  const cl = req.headers.get("content-length");
  if (cl !== null) {
    const n = Number(cl);
    if (Number.isFinite(n) && n > limite) {
      await req.body?.cancel().catch(() => {});
      throw grande(maxBytes);
    }
  }
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limite) {
      await reader.cancel().catch(() => {});
      throw grande(maxBytes);
    }
    partes.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of partes) {
    out.set(p, off);
    off += p.byteLength;
  }
  return out;
}

function opcoes(bruto: Record<string, unknown>): { situacao?: Situacao; canhoto?: boolean } {
  const r = OpcoesGeracaoSchema.safeParse(bruto);
  if (!r.success) throw entradaInvalida();
  const out: { situacao?: Situacao; canhoto?: boolean } = {};
  if (r.data.situacao !== undefined) out.situacao = r.data.situacao;
  if (r.data.canhoto !== undefined) out.canhoto = r.data.canhoto;
  return out;
}

async function bytesDoCampo(v: FormDataEntryValue, maxBytes: number): Promise<Uint8Array> {
  if (typeof v === "string") {
    const b = new TextEncoder().encode(v);
    if (b.byteLength > maxBytes) throw grande(maxBytes);
    return b;
  }
  if (v.size > maxBytes) throw grande(maxBytes);
  return new Uint8Array(await v.arrayBuffer());
}

export async function lerEntrada(req: Request, maxBytes: number): Promise<Entrada> {
  const tipo = (req.headers.get("content-type") ?? "").toLowerCase();

  if (tipo.startsWith("application/xml") || tipo.startsWith("text/xml")) {
    const q = new URL(req.url).searchParams;
    const bruto: Record<string, unknown> = {};
    for (const k of ["situacao", "canhoto"]) {
      const v = q.get(k);
      if (v !== null) bruto[k] = v;
    }
    const o = opcoes(bruto);
    const xml = await lerCorpo(req, maxBytes, maxBytes);
    if (xml.byteLength === 0) throw entradaInvalida();
    return { xml, ...o };
  }

  if (tipo.startsWith("multipart/form-data")) {
    const corpo = await lerCorpo(req, maxBytes + FOLGA_ENVELOPE, maxBytes);
    let fd: FormData;
    try {
      fd = await new Response(corpo as BodyInit, { headers: { "content-type": req.headers.get("content-type") ?? "" } }).formData();
    } catch {
      throw entradaInvalida();
    }
    const campoXml = fd.get("xml");
    if (campoXml === null) throw entradaInvalida();
    const bruto: Record<string, unknown> = {};
    for (const k of ["situacao", "canhoto"]) {
      const v = fd.get(k);
      if (typeof v === "string") bruto[k] = v;
    }
    const o = opcoes(bruto);
    const xml = await bytesDoCampo(campoXml, maxBytes);
    if (xml.byteLength === 0) throw entradaInvalida();
    const evento = fd.get("evento");
    const token = fd.get("cf-turnstile-response");
    const out: Entrada = { xml, ...o };
    // Campo marcado sem arquivo (ex.: Postman) chega vazio: equivale a não enviar o evento.
    if (evento !== null) {
      const bytes = await bytesDoCampo(evento, maxBytes);
      if (bytes.byteLength > 0) out.eventoXml = bytes;
    }
    if (typeof token === "string" && token !== "") out.turnstileToken = token;
    return out;
  }

  await req.body?.cancel().catch(() => {});
  throw entradaInvalida();
}
