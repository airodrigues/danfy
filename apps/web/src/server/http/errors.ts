import { DanfyError, mensagem, type Locale } from "@danfy/core";
import { log } from "../log";

export function respostaErro(
  erro: unknown,
  opts: { locale: Locale; requestId: string; cabecalhos?: HeadersInit },
): Response {
  const headers = new Headers(opts.cabecalhos);
  headers.set("X-Request-Id", opts.requestId);
  headers.set("Content-Type", "application/json; charset=utf-8");

  if (erro instanceof DanfyError) {
    const detalhes = erro.detalhes ?? {};
    if (erro.codigo === "LIMITE_EXCEDIDO") {
      const s = detalhes["retryAfterSegundos"];
      if (typeof s === "number" && Number.isFinite(s)) headers.set("Retry-After", String(Math.max(0, Math.ceil(s))));
    }
    return new Response(
      JSON.stringify({ codigo: erro.codigo, mensagem: mensagem(erro.codigo, opts.locale, detalhes), detalhes }),
      { status: erro.httpStatus, headers },
    );
  }

  // Erro de terceiros: nunca registrar nem devolver a mensagem original.
  log.erro("erro_nao_tratado", { requestId: opts.requestId, codigo: "ERRO_INTERNO" });
  return new Response(
    JSON.stringify({ codigo: "ERRO_INTERNO", mensagem: mensagem("ERRO_INTERNO", opts.locale), detalhes: {} }),
    { status: 500, headers },
  );
}
