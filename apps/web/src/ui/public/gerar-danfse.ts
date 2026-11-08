/**
 * Chamada ao POST /api/web/danfse e leitura dos cabeçalhos da resposta, compartilhada entre o conversor
 * da home (anônimo, com Turnstile) e a área de envio do histórico (logado, sem Turnstile).
 */

export interface ErroGeracao {
  codigo: string;
  mensagem: string;
  motivo?: string;
  /** `X-Request-Id` da resposta (ajuda no suporte). */
  requestId?: string;
}

export interface Cota {
  limite: number;
  restante: number;
}

export interface MetaGeracao {
  renderId: string;
  numero: string;
  prestador: string;
  valorCentavos: number | undefined;
  situacao: string;
  tpAmb: string;
}

export interface PedidoGeracao {
  nota: File;
  evento?: File | null;
  situacao?: string;
  canhoto?: boolean;
  locale: string;
  /** Só o anônimo envia; logado a rota não pede. */
  turnstileToken?: string | undefined;
}

export type RespostaGeracao =
  | {
      ok: true;
      pdf: Uint8Array;
      meta: MetaGeracao;
      cota: Cota | null;
      requestId: string | undefined;
      /** "web" quando havia sessão; "anonimo" caso contrário. */
      canal: "web" | "anonimo";
    }
  | { ok: false; erro: ErroGeracao; cota: Cota | null };

export function lerCota(h: Headers): Cota | null {
  const limite = Number(h.get("X-Danfy-Quota-Limit"));
  const restante = Number(h.get("X-Danfy-Quota-Remaining"));
  return h.get("X-Danfy-Quota-Limit") && Number.isFinite(limite) && Number.isFinite(restante)
    ? { limite, restante }
    : null;
}

function decodificar(v: string | null): string {
  if (!v) return "";
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

async function lerErro(res: Response): Promise<ErroGeracao> {
  const requestId = res.headers.get("X-Request-Id") ?? undefined;
  const extra = requestId ? { requestId } : {};
  try {
    const corpo = (await res.json()) as { codigo?: unknown; mensagem?: unknown; detalhes?: unknown };
    const detalhes = (corpo.detalhes ?? {}) as Record<string, unknown>;
    return {
      codigo: typeof corpo.codigo === "string" ? corpo.codigo : "ERRO_INTERNO",
      mensagem: typeof corpo.mensagem === "string" ? corpo.mensagem : "",
      ...(typeof detalhes["motivo"] === "string" ? { motivo: detalhes["motivo"] } : {}),
      ...extra,
    };
  } catch {
    // Rejeição de corpo grande pela plataforma vem sem JSON.
    return { codigo: res.status === 413 ? "ARQUIVO_GRANDE" : "ERRO_INTERNO", mensagem: "", ...extra };
  }
}

/** Nunca lança: falhas de rede viram `{ ok: false, erro: { codigo: "REDE" } }`. */
export async function enviarParaGeracao(p: PedidoGeracao): Promise<RespostaGeracao> {
  try {
    const fd = new FormData();
    fd.set("xml", p.nota);
    if (p.evento) fd.set("evento", p.evento);
    else fd.set("situacao", p.situacao ?? "normal");
    if (p.canhoto) fd.set("canhoto", "true");
    if (p.turnstileToken) fd.set("cf-turnstile-response", p.turnstileToken);
    const res = await fetch("/api/web/danfse", {
      method: "POST",
      body: fd,
      headers: { "x-danfy-locale": p.locale },
    });
    const cota = lerCota(res.headers);
    if (!res.ok) return { ok: false, erro: await lerErro(res), cota };
    const pdf = new Uint8Array(await res.arrayBuffer());
    const centavos = res.headers.get("X-Danfy-Valor-Centavos");
    return {
      ok: true,
      pdf,
      cota,
      requestId: res.headers.get("X-Request-Id") ?? undefined,
      canal: res.headers.get("X-Danfy-Canal") === "web" ? "web" : "anonimo",
      meta: {
        renderId: res.headers.get("X-Danfy-Render-Id") ?? "",
        numero: decodificar(res.headers.get("X-Danfy-Numero")),
        prestador: decodificar(res.headers.get("X-Danfy-Prestador")),
        valorCentavos: centavos ? Number(centavos) : undefined,
        situacao: res.headers.get("X-Danfy-Situacao") ?? "normal",
        tpAmb: res.headers.get("X-Danfy-Tp-Amb") ?? "1",
      },
    };
  } catch {
    return { ok: false, erro: { codigo: "REDE", mensagem: "" }, cota: null };
  }
}

/** Chave de mensagem `erros.<chave>.dica` mais específica disponível para o erro. */
export function chaveDicaErro(erro: ErroGeracao, existe: (chave: string) => boolean): string | undefined {
  return [`${erro.codigo}_${erro.motivo ?? ""}`, erro.codigo, "ERRO_INTERNO"].find((k) => existe(`${k}.dica`));
}
