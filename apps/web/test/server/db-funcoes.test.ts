import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../../src/server/db/schema";
import { criarBancoDeTeste, linhas, mensagemDoErro, type BancoDeTeste } from "../db/pglite";

let t: BancoDeTeste;
const U = "33333333-3333-4333-8333-333333333333";
let org: string;
let chave: string;

async function chamar(db: BancoDeTeste["db"], consulta: ReturnType<typeof sql>): Promise<number | null> {
  const r = linhas<Record<string, number | null>>(await db.execute(consulta));
  return Object.values(r[0] ?? {})[0] ?? null;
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

afterAll(async () => {
  await t.fechar();
});

describe("cota da organização", () => {
  it("reserva até o limite, devolve -1 quando cheio e volta a reservar após devolver", async () => {
    const svc = t.comoServico();
    const reservar = () => chamar(svc, sql`select reservar_cota_org(${org}::uuid, '2026-11', 2)`);
    const devolver = () => chamar(svc, sql`select devolver_cota_org(${org}::uuid, '2026-11')`);
    expect(await reservar()).toBe(1);
    expect(await reservar()).toBe(2);
    expect(await reservar()).toBe(-1);
    await devolver();
    expect(await reservar()).toBe(2);
  });

  it("devolver em zero mantém zero; períodos são independentes", async () => {
    const svc = t.comoServico();
    await chamar(svc, sql`select devolver_cota_org(${org}::uuid, '2026-10')`);
    await chamar(svc, sql`select devolver_cota_org(${org}::uuid, '2026-10')`);
    const r = linhas<{ quantidade: number }>(
      await t.db.execute(sql`select quantidade from usage_monthly where periodo = '2026-10'`),
    );
    expect(r.every((x) => x.quantidade === 0)).toBe(true);
    expect(await chamar(svc, sql`select reservar_cota_org(${org}::uuid, '2026-10', 2)`)).toBe(1);
  });

  it("limite 0 nunca reserva", async () => {
    expect(await chamar(t.comoServico(), sql`select reservar_cota_org(${org}::uuid, '2027-01', 0)`)).toBe(-1);
  });
});

describe("cota anônima", () => {
  it("reserva, enche, devolve e nunca fica abaixo de zero", async () => {
    const svc = t.comoServico();
    const reservar = () => chamar(svc, sql`select reservar_cota_anon('iphash', '2026-11-08'::date, 2)`);
    const devolver = () => chamar(svc, sql`select devolver_cota_anon('iphash', '2026-11-08'::date)`);
    expect(await reservar()).toBe(1);
    expect(await reservar()).toBe(2);
    expect(await reservar()).toBe(-1);
    await devolver();
    expect(await reservar()).toBe(2);
    await devolver();
    await devolver();
    await devolver();
    const [r] = linhas<{ quantidade: number }>(await t.db.execute(sql`select quantidade from anon_usage`));
    expect(r?.quantidade).toBe(0);
  });
});

describe("rajada por chave", () => {
  it("conta por minuto e bloqueia no limite", async () => {
    const svc = t.comoServico();
    const r = (min: string) => chamar(svc, sql`select reservar_rajada(${chave}::uuid, ${min}::timestamptz, 2)`);
    expect(await r("2026-11-08T12:00:00Z")).toBe(1);
    expect(await r("2026-11-08T12:00:00Z")).toBe(2);
    expect(await r("2026-11-08T12:00:00Z")).toBe(-1);
    expect(await r("2026-11-08T12:01:00Z")).toBe(1);
  });
});

describe("permissões", () => {
  it("authenticated não executa as funções de cota", async () => {
    const a = await t.comoUsuario(U);
    const casos = [
      sql`select reservar_cota_org(${org}::uuid, '2026-11', 5)`,
      sql`select devolver_cota_org(${org}::uuid, '2026-11')`,
      sql`select reservar_cota_anon('x', '2026-11-08'::date, 5)`,
      sql`select devolver_cota_anon('x', '2026-11-08'::date)`,
      sql`select reservar_rajada(${chave}::uuid, now(), 5)`,
    ];
    for (const c of casos) {
      const erro = await a.execute(c).then(
        () => "",
        (e) => mensagemDoErro(e),
      );
      expect(erro).toMatch(/permission denied/i);
    }
  });

  it("anon e authenticated não têm EXECUTE em nenhuma função (nem no gatilho)", async () => {
    const assinaturas = [
      "reservar_cota_org(uuid,text,int)",
      "devolver_cota_org(uuid,text)",
      "reservar_cota_anon(text,date,int)",
      "devolver_cota_anon(text,date)",
      "reservar_rajada(uuid,timestamptz,int)",
      "handle_new_user()",
    ];
    for (const papel of ["anon", "authenticated"]) {
      for (const assinatura of assinaturas) {
        const [r] = linhas<{ pode: boolean }>(
          await t.db.execute(
            sql`select has_function_privilege(${papel}, ${"public." + assinatura}, 'execute') as pode`,
          ),
        );
        expect(r?.pode, `${papel} ${assinatura}`).toBe(false);
      }
    }
    for (const assinatura of assinaturas.slice(0, 5)) {
      const [r] = linhas<{ pode: boolean }>(
        await t.db.execute(sql`select has_function_privilege('service_role', ${"public." + assinatura}, 'execute') as pode`),
      );
      expect(r?.pode, assinatura).toBe(true);
    }
  });

  it("funções definer travam o search_path", async () => {
    const r = linhas<{ proname: string; proconfig: string[] | null }>(
      await t.db.execute(sql`select proname, proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and prosecdef`),
    );
    expect(r).toHaveLength(6);
    for (const f of r) expect(f.proconfig?.join(","), f.proname).toMatch(/search_path=""/);
  });
});
