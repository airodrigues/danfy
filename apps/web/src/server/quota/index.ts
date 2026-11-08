import { DanfyError } from "@danfy/core";
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { organizations, usageMonthly } from "../db/schema";
import { lerSettings } from "../settings";
import { diaBrasilia, periodoBrasilia, segundosAteProximoDia, segundosAteProximoMes } from "./tempo";

export type AlvoCota = { tipo: "anon"; ipHash: string } | { tipo: "org"; orgId: string; apiKeyId?: string };

export interface Reserva {
  limite: number;
  restante: number;
  /** Idempotente: só a primeira chamada devolve a vaga. */
  devolver(): Promise<void>;
}

/** `db.execute` devolve `{ rows }` no PGlite e um array no postgres-js. */
function primeiroValor(resultado: unknown): number {
  const rows = (Array.isArray(resultado) ? resultado : ((resultado as { rows?: unknown[] }).rows ?? [])) as Record<
    string,
    unknown
  >[];
  return Number(Object.values(rows[0] ?? {})[0]);
}

function excedido(escopo: "dia" | "mes" | "rajada", limite: number, retryAfterSegundos: number): DanfyError {
  return new DanfyError("LIMITE_EXCEDIDO", { escopo, limite, retryAfterSegundos });
}

function reserva(limite: number, usado: number, devolverSql: () => Promise<unknown>): Reserva {
  let devolvida = false;
  return {
    limite,
    restante: Math.max(0, limite - usado),
    async devolver() {
      if (devolvida) return;
      devolvida = true;
      await devolverSql();
    },
  };
}

export async function reservarCota(db: Db, alvo: AlvoCota, agora: Date): Promise<Reserva> {
  const cfg = await lerSettings(db);

  if (alvo.tipo === "anon") {
    const dia = diaBrasilia(agora);
    const limite = cfg.anon_limite_diario;
    const n = primeiroValor(await db.execute(sql`select reservar_cota_anon(${alvo.ipHash}, ${dia}::date, ${limite})`));
    if (n < 0) throw excedido("dia", limite, segundosAteProximoDia(agora));
    return reserva(limite, n, () => db.execute(sql`select devolver_cota_anon(${alvo.ipHash}, ${dia}::date)`));
  }

  const [org] = await db
    .select({ override: organizations.limiteMensalOverride })
    .from(organizations)
    .where(eq(organizations.id, alvo.orgId));
  if (!org) throw new DanfyError("ERRO_INTERNO", { motivo: "ORGANIZACAO_INEXISTENTE" });
  const limite = org.override ?? cfg.gratis_limite_mensal;

  if (alvo.apiKeyId !== undefined) {
    const minuto = new Date(Math.floor(agora.getTime() / 60_000) * 60_000);
    const limiteRajada = cfg.api_rajada_por_minuto;
    const r = primeiroValor(
      await db.execute(
        sql`select reservar_rajada(${alvo.apiKeyId}::uuid, ${minuto.toISOString()}::timestamptz, ${limiteRajada})`,
      ),
    );
    if (r < 0) throw excedido("rajada", limiteRajada, 60 - Math.floor((agora.getTime() - minuto.getTime()) / 1000));
  }

  const periodo = periodoBrasilia(agora);
  const n = primeiroValor(await db.execute(sql`select reservar_cota_org(${alvo.orgId}::uuid, ${periodo}, ${limite})`));
  if (n < 0) throw excedido("mes", limite, segundosAteProximoMes(agora));
  return reserva(limite, n, () => db.execute(sql`select devolver_cota_org(${alvo.orgId}::uuid, ${periodo})`));
}

export async function usoDoMes(db: Db, orgId: string, agora: Date): Promise<{ usado: number; limite: number }> {
  const periodo = periodoBrasilia(agora);
  const [uso] = await db
    .select({ q: usageMonthly.quantidade })
    .from(usageMonthly)
    .where(and(eq(usageMonthly.orgId, orgId), eq(usageMonthly.periodo, periodo)));
  const [org] = await db
    .select({ o: organizations.limiteMensalOverride })
    .from(organizations)
    .where(eq(organizations.id, orgId));
  const cfg = await lerSettings(db);
  return { usado: uso?.q ?? 0, limite: org?.o ?? cfg.gratis_limite_mensal };
}
