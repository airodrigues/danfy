import { eq } from "drizzle-orm";
import { comoUsuarioReal } from "../../../../../server/db/como-usuario";
import type { Db } from "../../../../../server/db/client";
import { organizations } from "../../../../../server/db/schema";
import { listarRenders } from "../../../../../server/renders/queries";
import type { FiltrosUrl } from "./filtros-url";

/**
 * Leituras do usuário (RLS) para a página do histórico. Um cursor forjado ou ilegível (a URL é entrada
 * do usuário) não derruba a página: cai na primeira página, sem cursor. Cada tentativa é uma transação
 * própria, porque um erro do banco aborta a anterior.
 */
export async function lerHistoricoDoUsuario(
  db: Db,
  sessao: { userId: string; orgId: string },
  filtros: FiltrosUrl,
  agora: Date,
) {
  const ler = (f: FiltrosUrl) =>
    comoUsuarioReal(db, sessao.userId, async (udb) => {
      const lista = await listarRenders(
        udb,
        {
          periodo: f.periodo,
          ...(f.status ? { status: f.status } : {}),
          ...(f.canal ? { canal: f.canal } : {}),
          ...(f.q ? { busca: f.q } : {}),
          ...(f.cursor ? { cursor: f.cursor } : {}),
          orgId: sessao.orgId,
        },
        agora,
      );
      const [org] = await udb
        .select({ canhoto: organizations.canhotoPadrao })
        .from(organizations)
        .where(eq(organizations.id, sessao.orgId));
      return { lista, canhotoPadrao: org?.canhoto ?? false };
    });

  if (filtros.cursor) {
    try {
      return { ...(await ler(filtros)), filtros };
    } catch {
      const { cursor: _c, ...semCursor } = filtros;
      void _c;
      return { ...(await ler(semCursor)), filtros: semCursor as FiltrosUrl };
    }
  }
  return { ...(await ler(filtros)), filtros };
}
