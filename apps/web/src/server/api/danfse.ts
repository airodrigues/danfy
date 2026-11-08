import { DanfyError, type Locale } from "@danfy/core";
import { eq } from "drizzle-orm";
import { organizations } from "../db/schema";
import { gerarDanfse, type GerarDeps } from "../generation";
import type { RespostaJson } from "../http/contract";
import { respostaErro } from "../http/errors";
import { lerEntrada } from "../http/input";
import { negociarLocale } from "../http/locale";
import { novoRequestId } from "../http/request-id";
import { autenticarChave } from "../identity/api-keys";
import { lerSettings } from "../settings";

const VALIDADE_LINK_SEGUNDOS = 300;

function cabecalhosDeCota(limite: number, restante: number): Record<string, string> {
  return { "X-Danfy-Quota-Limit": String(limite), "X-Danfy-Quota-Remaining": String(restante) };
}

/** Cabeçalhos de cota de um erro apenas quando já são conhecidos (429 traz o limite em `detalhes`). */
function cotaDoErro(e: unknown): Record<string, string> | undefined {
  if (e instanceof DanfyError && e.codigo === "LIMITE_EXCEDIDO") {
    const limite = e.detalhes?.["limite"];
    if (typeof limite === "number") return cabecalhosDeCota(limite, 0);
  }
  return undefined;
}

/** JSON só se pedido com q > 0 e q >= o de application/pdf e de qualquer tipo curinga; padrão PDF. */
export function prefereJson(accept: string | null): boolean {
  if (!accept) return false;
  const q: Record<string, number> = {};
  for (const parte of accept.split(",")) {
    const [tipo, ...params] = parte.trim().toLowerCase().split(";");
    if (!tipo) continue;
    let peso = 1;
    for (const p of params) {
      const m = /^\s*q\s*=\s*([0-9.]+)\s*$/.exec(p);
      if (m) peso = Number.isFinite(Number(m[1])) ? Number(m[1]) : 0;
    }
    q[tipo.trim()] = Math.max(q[tipo.trim()] ?? 0, peso);
  }
  const json = q["application/json"] ?? 0;
  if (json <= 0) return false;
  const outros = Math.max(q["application/pdf"] ?? 0, q["*/*"] ?? 0, q["application/*"] ?? 0);
  return json >= outros;
}

export async function handleApiDanfse(req: Request, deps: GerarDeps): Promise<Response> {
  const requestId = novoRequestId();
  const accept = req.headers.get("accept-language");
  let locale: Locale = negociarLocale(accept);
  try {
    // API sem CORS: nenhuma resposta leva Access-Control-Allow-Origin e OPTIONS não é atendido.
    if (req.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST", "X-Request-Id": requestId } });
    }
    const identidade = await autenticarChave(deps.db, req.headers.get("authorization"));
    const [org] = await deps.db
      .select({ idioma: organizations.idiomaPadrao })
      .from(organizations)
      .where(eq(organizations.id, identidade.orgId));
    locale = negociarLocale(accept, org?.idioma === "en" ? "en" : "pt");

    const cfg = await lerSettings(deps.db);
    const entrada = await lerEntrada(req, cfg.xml_tamanho_max);
    const r = await gerarDanfse(deps, {
      identidade,
      xml: entrada.xml,
      ...(entrada.eventoXml ? { eventoXml: entrada.eventoXml } : {}),
      ...(entrada.situacao ? { situacao: entrada.situacao } : {}),
      ...(entrada.canhoto !== undefined ? { canhoto: entrada.canhoto } : {}),
      requestId,
    });

    const base = { "X-Request-Id": requestId, ...cabecalhosDeCota(r.cota.limite, r.cota.restante) };
    const { pdf, metadados } = r.resultado;

    if (prefereJson(req.headers.get("accept"))) {
      const corpo: RespostaJson = {
        id: r.renderId ?? "",
        chave: metadados.chave,
        numero: metadados.numero,
        pdfBase64: Buffer.from(pdf).toString("base64"),
        pdfUrl: r.pdfPath ? await deps.storage.urlAssinada(r.pdfPath, VALIDADE_LINK_SEGUNDOS) : "",
      };
      return Response.json(corpo, { status: 200, headers: base });
    }
    return new Response(pdf as BodyInit, {
      status: 200,
      headers: {
        ...base,
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${/^\d{50}$/.test(metadados.chave) ? `DANFSe-${metadados.chave}` : "DANFSe"}.pdf"`,
      },
    });
  } catch (e) {
    const cab = cotaDoErro(e);
    return respostaErro(e, { locale, requestId, ...(cab ? { cabecalhos: cab } : {}) });
  }
}
