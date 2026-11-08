import { DanfyError } from "@danfy/core";
import { log } from "../log";
import { respostaErro } from "./errors";
import { negociarLocale } from "./locale";
import { novoRequestId } from "./request-id";

/**
 * Monta as dependências dentro de um try/catch: variável de ambiente ausente vira 500 JSON ERRO_INTERNO
 * (motivo CONFIGURACAO) com X-Request-Id, em vez de um 500 vazio. Nunca registra o nome/valor da variável.
 */
export async function comDeps<T>(
  req: Request,
  construir: () => T,
  tratar: (deps: T) => Promise<Response>,
): Promise<Response> {
  let deps: T;
  try {
    deps = construir();
  } catch {
    const requestId = novoRequestId();
    log.erro("configuracao_invalida", { requestId, codigo: "ERRO_INTERNO", motivo: "CONFIGURACAO" });
    const locale = negociarLocale(req.headers.get("x-danfy-locale") ?? req.headers.get("accept-language"));
    return respostaErro(new DanfyError("ERRO_INTERNO", { motivo: "CONFIGURACAO" }), { locale, requestId });
  }
  return tratar(deps);
}
