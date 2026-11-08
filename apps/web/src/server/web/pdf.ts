import { DanfyError } from "@danfy/core";
import { and, eq, gt } from "drizzle-orm";
import type { Db } from "../db/client";
import { renders } from "../db/schema";
import { respostaErro } from "../http/errors";
import { negociarLocale } from "../http/locale";
import { novoRequestId } from "../http/request-id";
import type { ResolverSessao } from "../identity/session";
import type { PdfStorage } from "../storage";

const VALIDADE_LINK_SEGUNDOS = 300;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PdfGuardadoDeps {
  db: Db;
  storage: PdfStorage;
  resolverSessao: ResolverSessao;
  agora?: () => Date;
}

const naoEncontrado = (requestId: string): Response =>
  new Response(null, { status: 404, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } });

/** Redireciona o dono para o PDF guardado. Qualquer divergência vira 404 para não revelar a existência. */
export async function handlePdfGuardado(id: string, deps: PdfGuardadoDeps): Promise<Response> {
  const requestId = novoRequestId();
  const cabecalhos = { "Cache-Control": "no-store" };
  try {
    const sessao = await deps.resolverSessao();
    if (!sessao) {
      return respostaErro(new DanfyError("NAO_AUTENTICADO"), { locale: negociarLocale(null), requestId, cabecalhos });
    }
    if (!UUID.test(id)) return naoEncontrado(requestId);
    const agora = (deps.agora ?? (() => new Date()))();
    const [linha] = await deps.db
      .select({ pdfPath: renders.pdfPath })
      .from(renders)
      .where(
        and(
          eq(renders.id, id),
          eq(renders.orgId, sessao.orgId),
          eq(renders.status, "sucesso"),
          gt(renders.expiraEm, agora),
        ),
      );
    if (!linha?.pdfPath) return naoEncontrado(requestId);
    const url = await deps.storage.urlAssinada(linha.pdfPath, VALIDADE_LINK_SEGUNDOS);
    return new Response(null, {
      status: 302,
      headers: { Location: url, "Cache-Control": "no-store", "X-Request-Id": requestId },
    });
  } catch (e) {
    return respostaErro(e, { locale: negociarLocale(null), requestId, cabecalhos });
  }
}
