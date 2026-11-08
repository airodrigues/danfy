import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { ErroApp } from "../erros-app";

export interface ItemAuditoria {
  id: string;
  /** `null` = global; senão o nome da organização (ou o id, se ela já foi excluída). */
  alvo: string | null;
  chave: string;
  valorDe: unknown;
  valorPara: unknown;
  /** Nome do admin quando houver perfil; senão o id curto. */
  quem: string;
  alteradoEm: Date;
}

const LIMITE_PADRAO = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TS = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d{1,6})?([+-]\d{2}(:?\d{2})?|Z)$/;

function codificar(ts: string, id: string): string {
  return Buffer.from(JSON.stringify([ts, id]), "utf8").toString("base64url");
}

function decodificar(cursor: string): { ts: string; id: string } {
  try {
    const v: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (Array.isArray(v) && typeof v[0] === "string" && typeof v[1] === "string" && TS.test(v[0]) && UUID.test(v[1])) {
      return { ts: v[0], id: v[1] };
    }
  } catch {
    // cai no erro abaixo
  }
  throw new ErroApp("VALIDACAO", "cursor");
}

type Linha = {
  id: string;
  alvo: string;
  org_nome: string | null;
  chave: string;
  valor_de: unknown;
  valor_para: unknown;
  alterado_por: string | null;
  perfil_nome: string | null;
  alterado_em: string | Date;
  ts: string;
};

/** Leitura global (service role, após a checagem de admin + aal2). Mais novo primeiro, cursor por (data, id). */
export async function listarAuditoria(
  db: Db,
  p: { cursor?: string; limite?: number } = {},
): Promise<{ itens: ItemAuditoria[]; proximo: string | null }> {
  const limite = Math.min(Math.max(p.limite ?? LIMITE_PADRAO, 1), 200);
  const c = p.cursor ? decodificar(p.cursor) : null;
  const depois = c ? sql`where (a.alterado_em, a.id) < (${c.ts}::timestamptz, ${c.id}::uuid)` : sql``;
  const r = await db.execute<Linha>(sql`
    select a.id, a.alvo, o.nome as org_nome, a.chave, a.valor_de, a.valor_para, a.alterado_por,
           pr.nome as perfil_nome, a.alterado_em, a.alterado_em::text as ts
    from settings_audit a
    left join organizations o on a.alvo ~ '^[0-9a-f-]{36}$' and o.id::text = a.alvo
    left join profiles pr on pr.user_id = a.alterado_por
    ${depois}
    order by a.alterado_em desc, a.id desc
    limit ${limite + 1}`);
  const linhas = (Array.isArray(r) ? r : ((r as { rows?: Linha[] }).rows ?? [])) as Linha[];
  const pagina = linhas.slice(0, limite);
  const ultima = pagina[pagina.length - 1];
  return {
    itens: pagina.map((l) => ({
      id: l.id,
      alvo: l.alvo === "global" ? null : (l.org_nome ?? l.alvo),
      chave: l.chave,
      valorDe: l.valor_de,
      valorPara: l.valor_para,
      quem: l.perfil_nome ?? (l.alterado_por ? l.alterado_por.slice(0, 8) : "—"),
      alteradoEm: new Date(l.alterado_em),
    })),
    proximo: linhas.length > limite && ultima ? codificar(ultima.ts, ultima.id) : null,
  };
}
