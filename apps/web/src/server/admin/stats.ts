import { desc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { organizations, quotaRequests, usageMonthly } from "../db/schema";
import { diaBrasilia, periodoBrasilia } from "../quota/tempo";
import { lerSettings } from "../settings";

export interface Estatisticas {
  /** 30 dias de Brasília, do mais antigo ao de hoje (dias sem geração vêm zerados). */
  porDia: { dia: string; sucesso: number; erro: number }[];
  errosPorCodigo: { codigo: string; total: number }[];
  /** Top 10 do mês corrente. */
  maioresOrgs: { orgId: string; nome: string; usado: number; limite: number }[];
  pedidosAbertos: number;
}

const DIAS = 30;

function somarDias(dia: string, n: number): string {
  const [a, m, d] = dia.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Leituras globais: o chamador já checou admin + aal2 e passa o banco com a service role (RLS nega o resto). */
export async function estatisticas(db: Db, agora: Date): Promise<Estatisticas> {
  const hoje = diaBrasilia(agora);
  const inicio = somarDias(hoje, -(DIAS - 1));
  const fim = somarDias(hoje, 1);
  const janela = sql`criado_em >= (${inicio}::date)::timestamp at time zone 'America/Sao_Paulo'
    and criado_em < (${fim}::date)::timestamp at time zone 'America/Sao_Paulo'`;

  const dias = await db.execute<{ dia: string; status: string; total: number }>(sql`
    select ((criado_em at time zone 'America/Sao_Paulo')::date)::text as dia, status::text as status, count(*)::int as total
    from renders where ${janela} group by 1, 2`);
  const mapa = new Map<string, { sucesso: number; erro: number }>();
  for (const l of linhasDe<{ dia: string; status: string; total: number }>(dias)) {
    const m = mapa.get(l.dia) ?? { sucesso: 0, erro: 0 };
    if (l.status === "sucesso") m.sucesso += Number(l.total);
    else m.erro += Number(l.total);
    mapa.set(l.dia, m);
  }
  const porDia = Array.from({ length: DIAS }, (_, i) => {
    const dia = somarDias(inicio, i);
    return { dia, sucesso: mapa.get(dia)?.sucesso ?? 0, erro: mapa.get(dia)?.erro ?? 0 };
  });

  const erros = await db.execute<{ codigo: string; total: number }>(sql`
    select coalesce(codigo_erro, 'DESCONHECIDO') as codigo, count(*)::int as total
    from renders where status = 'erro' and ${janela}
    group by 1 order by 2 desc, 1 asc`);
  const errosPorCodigo = linhasDe<{ codigo: string; total: number }>(erros).map((l) => ({
    codigo: l.codigo,
    total: Number(l.total),
  }));

  const globais = await lerSettings(db);
  const orgs = await db
    .select({
      orgId: organizations.id,
      nome: organizations.nome,
      usado: usageMonthly.quantidade,
      override: organizations.limiteMensalOverride,
    })
    .from(usageMonthly)
    .innerJoin(organizations, eq(organizations.id, usageMonthly.orgId))
    .where(eq(usageMonthly.periodo, periodoBrasilia(agora)))
    .orderBy(desc(usageMonthly.quantidade), organizations.nome)
    .limit(10);

  const [pedidos] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(quotaRequests)
    .where(eq(quotaRequests.status, "aberto"));

  return {
    porDia,
    errosPorCodigo,
    maioresOrgs: orgs.map((o) => ({
      orgId: o.orgId,
      nome: o.nome,
      usado: o.usado,
      limite: o.override ?? globais.gratis_limite_mensal,
    })),
    pedidosAbertos: Number(pedidos?.n ?? 0),
  };
}

/** `db.execute` devolve `{ rows }` no PGlite e um array no postgres-js. */
function linhasDe<T>(r: unknown): T[] {
  return (Array.isArray(r) ? r : ((r as { rows?: T[] }).rows ?? [])) as T[];
}
