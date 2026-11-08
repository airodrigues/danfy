"use server";

import { comoUsuarioReal } from "../../../../../server/db/como-usuario";
import { obterDb, obterResolverSessao } from "../../../../../server/deps";
import { obterRender, type DetalheRender } from "../../../../../server/renders/queries";

/**
 * Detalhe de uma geração para o painel lateral. Server Actions são endpoints públicos: a sessão é
 * resolvida aqui (o layout não roda de novo na navegação suave) e a leitura passa pelo RLS do usuário,
 * além do filtro explícito pela organização da sessão.
 */
export async function carregarDetalhe(id: string): Promise<DetalheRender | null> {
  const sessao = await obterResolverSessao()();
  if (!sessao) return null;
  return comoUsuarioReal(obterDb(), sessao.userId, (db) => obterRender(db, id, new Date(), sessao.orgId));
}
