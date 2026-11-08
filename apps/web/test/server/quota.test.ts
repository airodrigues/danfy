import { DanfyError } from "@danfy/core";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as s from "../../src/server/db/schema";
import { reservarCota, usoDoMes } from "../../src/server/quota";
import { segundosAteProximoDia } from "../../src/server/quota/tempo";
import { alterarSetting, limparCacheSettings } from "../../src/server/settings";
import { criarBancoDeTeste, type BancoDeTeste } from "../db/pglite";

let t: BancoDeTeste;
const U = "55555555-5555-4555-8555-555555555555";
let org: string;
let chave: string;
const agora = new Date("2026-11-08T15:00:30Z");

async function definirUso(q: number) {
  await t.db.delete(s.usageMonthly);
  await t.db.insert(s.usageMonthly).values({ orgId: org, periodo: "2026-11", quantidade: q });
}
async function definirOverride(v: number | null) {
  await t.db.update(s.organizations).set({ limiteMensalOverride: v }).where(eq(s.organizations.id, org));
}
async function erroDe(p: Promise<unknown>): Promise<DanfyError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(DanfyError);
    return e as DanfyError;
  }
  throw new Error("esperava rejeição");
}

beforeAll(async () => {
  t = await criarBancoDeTeste();
  await t.db.execute(sql`insert into auth.users (id, email) values (${U}, 'u@exemplo.com')`);
  org = (await t.db.select().from(s.organizations))[0]!.id;
  const [k] = await t.db
    .insert(s.apiKeys)
    .values({ orgId: org, nome: "k", prefixo: "dfy_live_abc", hashSha256: "h".repeat(64) })
    .returning();
  chave = k!.id;
});
beforeEach(() => limparCacheSettings());
afterAll(async () => {
  await t.fechar();
});

describe("cota da organização", () => {
  it("99/100 com 5 simultâneas: exatamente 1 sucesso e 4 LIMITE_EXCEDIDO (mes)", async () => {
    await definirOverride(100);
    await definirUso(99);
    const svc = t.comoServico();
    const r = await Promise.allSettled(
      Array.from({ length: 5 }, () => reservarCota(svc, { tipo: "org", orgId: org }, agora)),
    );
    const ok = r.filter((x) => x.status === "fulfilled");
    const falhas = r.filter((x): x is PromiseRejectedResult => x.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(falhas).toHaveLength(4);
    for (const f of falhas) {
      expect(f.reason).toBeInstanceOf(DanfyError);
      expect(f.reason.codigo).toBe("LIMITE_EXCEDIDO");
      expect(f.reason.detalhes).toMatchObject({ escopo: "mes", limite: 100 });
    }
    expect((await usoDoMes(svc, org, agora)).usado).toBe(100);
  });

  it("devolver() é idempotente e restante é correto", async () => {
    await definirOverride(10);
    await definirUso(0);
    const svc = t.comoServico();
    const a = await reservarCota(svc, { tipo: "org", orgId: org }, agora);
    expect(a).toMatchObject({ limite: 10, restante: 9 });
    const b = await reservarCota(svc, { tipo: "org", orgId: org }, agora);
    expect(b.restante).toBe(8);
    await b.devolver();
    await b.devolver();
    expect(await usoDoMes(svc, org, agora)).toEqual({ usado: 1, limite: 10 });
  });

  it("override null usa gratis_limite_mensal", async () => {
    await definirOverride(null);
    await definirUso(0);
    const svc = t.comoServico();
    const r = await reservarCota(svc, { tipo: "org", orgId: org }, agora);
    expect(r).toMatchObject({ limite: 100, restante: 99 });
    await alterarSetting(svc, { chave: "gratis_limite_mensal", valor: 7, por: U });
    expect((await usoDoMes(svc, org, agora)).limite).toBe(7);
  });

  it("retryAfter do mês aponta para o próximo mês de Brasília", async () => {
    await definirOverride(1);
    await definirUso(1);
    const e = await erroDe(
      reservarCota(t.comoServico(), { tipo: "org", orgId: org }, new Date("2026-11-30T12:00:00Z")),
    );
    expect(e.detalhes).toMatchObject({ escopo: "mes", limite: 1, retryAfterSegundos: 15 * 3600 });
  });

  it("organização inexistente falha com erro tipado", async () => {
    await expect(
      reservarCota(t.comoServico(), { tipo: "org", orgId: "99999999-9999-4999-8999-999999999999" }, agora),
    ).rejects.toBeInstanceOf(DanfyError);
  });
});

describe("cota anônima", () => {
  it("limite 10: o 11º falha com escopo dia e retryAfter até 00:00 BRT", async () => {
    const svc = t.comoServico();
    const instante = new Date("2026-11-09T02:59:59Z"); // ainda 08/11 em BRT
    let ultima;
    for (let i = 1; i <= 10; i++) {
      ultima = await reservarCota(svc, { tipo: "anon", ipHash: "h1" }, instante);
      expect(ultima.restante).toBe(10 - i);
    }
    expect(ultima!.limite).toBe(10);
    const e = await erroDe(reservarCota(svc, { tipo: "anon", ipHash: "h1" }, instante));
    expect(e.detalhes).toEqual({ escopo: "dia", limite: 10, retryAfterSegundos: segundosAteProximoDia(instante) });
    expect(e.detalhes["retryAfterSegundos"]).toBe(1);
    const r = await reservarCota(svc, { tipo: "anon", ipHash: "h1" }, new Date("2026-11-09T03:00:00Z"));
    expect(r.restante).toBe(9);
  });

  it("devolver anon libera uma vaga, uma única vez", async () => {
    const svc = t.comoServico();
    await reservarCota(svc, { tipo: "anon", ipHash: "h2" }, agora);
    const r = await reservarCota(svc, { tipo: "anon", ipHash: "h2" }, agora);
    await r.devolver();
    await r.devolver();
    const rows = await t.db.select().from(s.anonUsage).where(eq(s.anonUsage.ipHash, "h2"));
    expect(rows[0]!.quantidade).toBe(1);
  });
});

describe("rajada", () => {
  it("2/min: 3ª rejeita com escopo rajada; rajada não é devolvida; novo minuto libera", async () => {
    await definirOverride(1000);
    await definirUso(0);
    const svc = t.comoServico();
    await alterarSetting(svc, { chave: "api_rajada_por_minuto", valor: 2, por: U });
    const alvo = { tipo: "org", orgId: org, apiKeyId: chave } as const;
    const r1 = await reservarCota(svc, alvo, agora);
    await r1.devolver();
    await reservarCota(svc, alvo, agora);
    const e = await erroDe(reservarCota(svc, alvo, agora));
    expect(e.detalhes).toMatchObject({ escopo: "rajada", limite: 2, retryAfterSegundos: 30 });
    expect(e.detalhes["retryAfterSegundos"] as number).toBeLessThanOrEqual(60);
    // a cota mensal da 3ª tentativa não foi consumida
    expect((await usoDoMes(svc, org, agora)).usado).toBe(1);
    await reservarCota(svc, alvo, new Date("2026-11-08T15:01:00Z"));
  });
});
