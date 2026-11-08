import { and, desc, eq, gt, gte, ilike, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { renders } from "../db/schema";
import { ErroApp } from "../erros-app";

export type PeriodoHistorico = "7d" | "30d" | "90d" | { de: string; ate: string };

export interface FiltrosHistorico {
  periodo: PeriodoHistorico;
  status?: "sucesso" | "erro";
  canal?: "web" | "api";
  busca?: string;
  cursor?: string;
  /** Padrão 50. */
  limite?: number;
  /** Defesa em profundidade além do RLS (a página sempre informa a organização da sessão). */
  orgId?: string;
}

export interface LinhaHistorico {
  id: string;
  criadoEm: Date;
  numero: string | null;
  tomadorNome: string | null;
  /** Centavos (a coluna é bigint em modo number). */
  valorLiquidoCentavos: number | null;
  canal: "web" | "api";
  status: "sucesso" | "erro";
  codigoErro: string | null;
  situacao: "normal" | "cancelada" | "substituida";
}

export interface DetalheRender extends LinhaHistorico {
  chave: string | null;
  competencia: string | null;
  prestadorDoc: string | null;
  prestadorNome: string | null;
  tomadorDoc: string | null;
  tpAmb: number | null;
  expiraEm: Date;
  /** Há PDF guardado para baixar/pré-visualizar. */
  temPdf: boolean;
}

const LIMITE_PADRAO = 50;
const DIA_MS = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}(:?\d{2})?|Z)?$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Cursor opaco: `criado_em` (texto, com a precisão total do banco) e `id`, em base64url. */
export function codificarCursor(criadoEm: string, id: string): string {
  return Buffer.from(JSON.stringify([criadoEm, id]), "utf8").toString("base64url");
}

function decodificarCursor(cursor: string): { criadoEm: string; id: string } {
  try {
    const v: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (Array.isArray(v) && typeof v[0] === "string" && typeof v[1] === "string" && UUID.test(v[1])) {
      if (TIMESTAMP.test(v[0])) return { criadoEm: v[0], id: v[1] };
    }
  } catch {
    // cai no erro abaixo
  }
  throw new ErroApp("VALIDACAO", "cursor");
}

function condicaoPeriodo(periodo: PeriodoHistorico, agora: Date): SQL {
  if (typeof periodo === "string") {
    const dias = periodo === "7d" ? 7 : periodo === "90d" ? 90 : 30;
    return gte(renders.criadoEm, new Date(agora.getTime() - dias * DIA_MS)) as SQL;
  }
  if (!DATA.test(periodo.de) || !DATA.test(periodo.ate)) throw new ErroApp("VALIDACAO", "periodo");
  // Dias inteiros de Brasília: de 00:00 do primeiro dia até 00:00 do dia seguinte ao último.
  return sql`${renders.criadoEm} >= (${periodo.de}::date)::timestamp at time zone 'America/Sao_Paulo'
    and ${renders.criadoEm} < ((${periodo.ate}::date + 1)::timestamp at time zone 'America/Sao_Paulo')`;
}

function condicaoBusca(busca: string): SQL | undefined {
  const texto = busca.trim();
  if (!texto) return undefined;
  const digitos = texto.replace(/\D/g, "");
  const partes: SQL[] = [];
  if (digitos) {
    const prefixo = `${digitos.replace(/[\\%_]/g, "\\$&")}%`;
    partes.push(
      sql`${renders.chave} like ${prefixo}`,
      eq(renders.numero, digitos),
      eq(renders.prestadorDoc, digitos),
      eq(renders.tomadorDoc, digitos),
    );
  }
  if (/\p{L}/u.test(texto)) {
    const trecho = `%${texto.replace(/[\\%_]/g, "\\$&")}%`;
    partes.push(ilike(renders.tomadorNome, trecho), ilike(renders.prestadorNome, trecho));
  }
  return partes.length ? or(...partes) : undefined;
}

/**
 * Histórico da organização, mais recentes primeiro. `db` deve rodar como o usuário (RLS): a visibilidade
 * por organização vem do banco; `orgId` é só uma segunda trava. Linhas expiradas não aparecem.
 */
export async function listarRenders(
  db: Db,
  f: FiltrosHistorico,
  agora: Date,
): Promise<{ itens: LinhaHistorico[]; proximoCursor: string | null }> {
  const limite = Math.min(Math.max(Math.trunc(f.limite ?? LIMITE_PADRAO), 1), 200);
  const condicoes: (SQL | undefined)[] = [
    gt(renders.expiraEm, agora),
    condicaoPeriodo(f.periodo, agora),
    f.status ? eq(renders.status, f.status) : undefined,
    f.canal ? eq(renders.canal, f.canal) : undefined,
    f.orgId ? eq(renders.orgId, f.orgId) : undefined,
    f.busca ? condicaoBusca(f.busca) : undefined,
  ];
  if (f.cursor) {
    const c = decodificarCursor(f.cursor);
    condicoes.push(sql`(${renders.criadoEm}, ${renders.id}) < (${c.criadoEm}::timestamptz, ${c.id}::uuid)`);
  }

  const rows = await db
    .select({
      id: renders.id,
      criadoEm: renders.criadoEm,
      criadoTexto: sql<string>`${renders.criadoEm}::text`,
      numero: renders.numero,
      tomadorNome: renders.tomadorNome,
      valorLiquidoCentavos: renders.valorLiquido,
      canal: renders.canal,
      status: renders.status,
      codigoErro: renders.codigoErro,
      situacao: renders.situacao,
    })
    .from(renders)
    .where(and(...condicoes))
    .orderBy(desc(renders.criadoEm), desc(renders.id))
    .limit(limite + 1);

  const pagina = rows.slice(0, limite);
  const ultimo = pagina[pagina.length - 1];
  const proximoCursor = rows.length > limite && ultimo ? codificarCursor(ultimo.criadoTexto, ultimo.id) : null;
  return {
    itens: pagina.map((r) => ({
      id: r.id,
      criadoEm: r.criadoEm,
      numero: r.numero,
      tomadorNome: r.tomadorNome,
      valorLiquidoCentavos: r.valorLiquidoCentavos,
      canal: r.canal,
      status: r.status,
      codigoErro: r.codigoErro,
      situacao: r.situacao,
    })),
    proximoCursor,
  };
}

/** Detalhe de uma geração visível ao usuário (RLS) e ainda não expirada; `null` se não houver. */
export async function obterRender(
  db: Db,
  id: string,
  agora: Date = new Date(),
  orgId?: string,
): Promise<DetalheRender | null> {
  if (!UUID.test(id)) return null;
  const [r] = await db
    .select({
      id: renders.id,
      criadoEm: renders.criadoEm,
      numero: renders.numero,
      tomadorNome: renders.tomadorNome,
      valorLiquidoCentavos: renders.valorLiquido,
      canal: renders.canal,
      status: renders.status,
      codigoErro: renders.codigoErro,
      situacao: renders.situacao,
      chave: renders.chave,
      competencia: renders.competencia,
      prestadorDoc: renders.prestadorDoc,
      prestadorNome: renders.prestadorNome,
      tomadorDoc: renders.tomadorDoc,
      tpAmb: renders.tpAmb,
      expiraEm: renders.expiraEm,
      pdfPath: renders.pdfPath,
    })
    .from(renders)
    .where(and(eq(renders.id, id), gt(renders.expiraEm, agora), orgId ? eq(renders.orgId, orgId) : undefined))
    .limit(1);
  if (!r) return null;
  const { pdfPath, ...resto } = r;
  return { ...resto, temPdf: r.status === "sucesso" && !!pdfPath };
}
