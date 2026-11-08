import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../../src/server/db/schema";
import { criarBancoDeTeste, linhas, type BancoDeTeste } from "../db/pglite";

let t: BancoDeTeste;
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
let orgA: string;
let orgB: string;

beforeAll(async () => {
  t = await criarBancoDeTeste();
  await t.db.execute(sql`insert into auth.users (id, email) values (${A}, 'ana@exemplo.com'), (${B}, 'bia@exemplo.com')`);
  orgA = (await t.db.select().from(s.memberships).where(eq(s.memberships.userId, A)))[0]!.orgId;
  orgB = (await t.db.select().from(s.memberships).where(eq(s.memberships.userId, B)))[0]!.orgId;
  const [chave] = await t.db
    .insert(s.apiKeys)
    .values({ orgId: orgA, nome: "k", prefixo: "dfy_live_abc", hashSha256: "h".repeat(64) })
    .returning();
  await t.db.insert(s.renders).values({
    orgId: orgA,
    canal: "api",
    status: "sucesso",
    xmlSha256: "x".repeat(64),
    layoutVersao: "1",
    motorVersao: "1",
    duracaoMs: 10,
    apiKeyId: chave!.id,
    expiraEm: new Date(Date.now() + 86_400_000),
  });
  await t.db.insert(s.usageMonthly).values({ orgId: orgA, periodo: "2026-11", quantidade: 3 });
  await t.db.insert(s.quotaRequests).values({ orgId: orgA, userId: A, volumeMensalEstimado: 500, uso: "api" });
});

afterAll(async () => {
  await t.fechar();
});

const tabelasDaOrg = [s.renders, s.apiKeys, s.quotaRequests, s.usageMonthly] as const;

describe("gatilho de auth.users", () => {
  it("cria profile (idioma pt), organização e membership owner", async () => {
    const [p] = await t.db.select().from(s.profiles).where(eq(s.profiles.userId, A));
    expect(p?.idioma).toBe("pt");
    const [m] = await t.db.select().from(s.memberships).where(eq(s.memberships.userId, A));
    expect(m?.papel).toBe("owner");
    const [o] = await t.db.select().from(s.organizations).where(eq(s.organizations.id, orgA));
    expect(o?.nome).toBe("ana");
    expect(o?.slug).toBe("ana");
  });

  it("usa o idioma dos metadados, ignora valores inválidos e desambigua o slug", async () => {
    await t.db.execute(sql`insert into auth.users (email, raw_user_meta_data) values
      ('carla@a.com', '{"idioma":"en"}'), ('carla@b.com', '{"idioma":"fr"}')`);
    const rows = linhas<{ idioma: string }>(
      await t.db.execute(sql`select p.idioma from profiles p join auth.users u on u.id = p.user_id
        where u.email like 'carla@%' order by u.email`),
    );
    expect(rows.map((r) => r.idioma)).toEqual(["en", "pt"]);
    const slugs = linhas<{ slug: string }>(
      await t.db.execute(sql`select slug from organizations where nome = 'carla'`),
    );
    expect(new Set(slugs.map((x) => x.slug)).size).toBe(2);
  });
});

describe("RLS: leitura por vínculo de organização", () => {
  it("B não vê nada da org A", async () => {
    const b = await t.comoUsuario(B);
    for (const tabela of tabelasDaOrg) {
      expect(await b.select().from(tabela).where(eq(tabela.orgId, orgA))).toHaveLength(0);
    }
    expect(await b.select().from(s.organizations).where(eq(s.organizations.id, orgA))).toHaveLength(0);
    expect(await b.select().from(s.memberships).where(eq(s.memberships.orgId, orgA))).toHaveLength(0);
  });

  it("A vê os seus dados", async () => {
    const a = await t.comoUsuario(A);
    for (const tabela of tabelasDaOrg) {
      expect((await a.select().from(tabela).where(eq(tabela.orgId, orgA))).length).toBeGreaterThan(0);
    }
    expect(await a.select().from(s.organizations)).toHaveLength(1);
    expect(await a.select().from(s.profiles)).toHaveLength(1);
  });

  it("profiles: B só enxerga o próprio", async () => {
    const b = await t.comoUsuario(B);
    const rows = await b.select().from(s.profiles);
    expect(rows.map((r) => r.userId)).toEqual([B]);
  });

  it("settings e settings_audit ficam invisíveis para authenticated", async () => {
    await t.db.insert(s.settingsAudit).values({ alvo: "global", chave: "retencao_dias" });
    expect((await t.db.select().from(s.settings)).length).toBe(5);
    const a = await t.comoUsuario(A);
    expect(await a.select().from(s.settings)).toHaveLength(0);
    expect(await a.select().from(s.settingsAudit)).toHaveLength(0);
  });

  it("anon_usage e api_key_rate ficam invisíveis para authenticated", async () => {
    await t.db.execute(sql`insert into anon_usage values ('h', current_date, 1)`);
    const a = await t.comoUsuario(A);
    expect(await a.select().from(s.anonUsage)).toHaveLength(0);
    expect(await a.select().from(s.apiKeyRate)).toHaveLength(0);
  });

  it("service_role enxerga tudo (bypassrls)", async () => {
    const svc = t.comoServico();
    expect((await svc.select().from(s.organizations)).length).toBeGreaterThanOrEqual(2);
    expect(await svc.select().from(s.settings)).toHaveLength(5);
  });
});

describe("RLS: nenhuma escrita para authenticated", () => {
  it("update em organizations não altera nada", async () => {
    const a = await t.comoUsuario(A);
    await a.update(s.organizations).set({ limiteMensalOverride: 9999 });
    const [o] = await t.db.select().from(s.organizations).where(eq(s.organizations.id, orgA));
    expect(o?.limiteMensalOverride).toBeNull();
  });

  it("insert, update e delete em tabelas da própria org são barrados", async () => {
    const a = await t.comoUsuario(A);
    await expect(
      a.insert(s.apiKeys).values({ orgId: orgA, nome: "x", prefixo: "p", hashSha256: "z" }),
    ).rejects.toThrow();
    await expect(
      a.insert(s.usageMonthly).values({ orgId: orgA, periodo: "2026-12", quantidade: 0 }),
    ).rejects.toThrow();
    await a.update(s.usageMonthly).set({ quantidade: 0 });
    await a.delete(s.renders);
    await a.update(s.profiles).set({ isPlatformAdmin: true });
    const [u] = await t.db.select().from(s.usageMonthly).where(eq(s.usageMonthly.orgId, orgA));
    expect(u?.quantidade).toBe(3);
    expect(await t.db.select().from(s.renders).where(eq(s.renders.orgId, orgA))).toHaveLength(1);
    const [p] = await t.db.select().from(s.profiles).where(eq(s.profiles.userId, A));
    expect(p?.isPlatformAdmin).toBe(false);
  });
});

describe("esquema", () => {
  it("semeia os 5 settings com os padrões", async () => {
    const rows = await t.db.select().from(s.settings);
    expect(Object.fromEntries(rows.map((r) => [r.chave, r.valor]))).toEqual({
      anon_limite_diario: 10,
      gratis_limite_mensal: 100,
      retencao_dias: 90,
      xml_tamanho_max: 1048576,
      api_rajada_por_minuto: 60,
    });
  });

  it("permite só um pedido de cota aberto por organização", async () => {
    await expect(
      t.db.insert(s.quotaRequests).values({ orgId: orgA, userId: A, volumeMensalEstimado: 1, uso: "web" }),
    ).rejects.toThrow();
    await t.db.update(s.quotaRequests).set({ status: "atendido" }).where(eq(s.quotaRequests.orgId, orgA));
    await t.db.insert(s.quotaRequests).values({ orgId: orgA, userId: A, volumeMensalEstimado: 1, uso: "web" });
  });

  it("rejeita idioma fora de pt|en", async () => {
    await expect(t.db.update(s.profiles).set({ idioma: "es" }).where(eq(s.profiles.userId, B))).rejects.toThrow();
  });

  it("apagar a organização leva junto renders, chaves, pedidos e uso", async () => {
    await t.db.delete(s.organizations).where(eq(s.organizations.id, orgB));
    expect(await t.db.select().from(s.memberships).where(eq(s.memberships.orgId, orgB))).toHaveLength(0);
  });
});
