import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../../src/server/db/schema";
import { executarRetencao, tratarCron } from "../../src/server/retention";
import { criarStorageMemoria, type PdfStorage } from "../../src/server/storage";
import { criarBancoDeTeste, linhas, type BancoDeTeste } from "../db/pglite";

let t: BancoDeTeste;
let org: string;
const AGORA = new Date("2026-11-08T06:00:00Z");

beforeAll(async () => {
  t = await criarBancoDeTeste();
  org = (await t.db.insert(s.organizations).values({ nome: "Org", slug: "org-ret" }).returning())[0]!.id;
});
afterAll(async () => {
  await t.fechar();
});

/** Insere `n` renders com PDF; vencidos ou válidos conforme `expira`. */
async function semear(prefixo: string, n: number, expira: string, storage: PdfStorage) {
  await t.db.execute(sql`
    insert into renders (org_id, canal, status, xml_sha256, pdf_path, layout_versao, motor_versao, duracao_ms, expira_em)
    select ${org}::uuid, 'web', 'sucesso', 'h', ${prefixo}::text || '/' || g || '.pdf', 'v', 'm', 1, ${expira}::timestamptz
    from generate_series(1, ${n}::int) g`);
  for (let g = 1; g <= n; g++) await storage.put(`${prefixo}/${g}.pdf`, new Uint8Array([1]));
}

async function contar(): Promise<number> {
  return Number(linhas<{ n: string }>(await t.db.execute(sql`select count(*) n from renders`))[0]!.n);
}

describe("retenção", () => {
  it("remove 1200 vencidos em lotes de 500, preserva os válidos e é idempotente", async () => {
    const storage = criarStorageMemoria();
    const lotes: number[] = [];
    const original = storage.remover.bind(storage);
    storage.remover = async (p) => {
      lotes.push(p.length);
      return original(p);
    };
    await semear("velho", 1200, "2026-08-01T00:00:00Z", storage);
    await semear("novo", 10, "2027-01-01T00:00:00Z", storage);

    const r = await executarRetencao({ db: t.db, storage }, AGORA);
    expect(r.pdfsRemovidos).toBe(1200);
    expect(r.rendersRemovidos).toBe(1200);
    expect(lotes).toEqual([500, 500, 200]);
    expect(storage.objetos.size).toBe(10);
    expect([...storage.objetos.keys()].every((k) => k.startsWith("novo/"))).toBe(true);
    expect(await contar()).toBe(10);

    const deNovo = await executarRetencao({ db: t.db, storage }, AGORA);
    expect(deNovo).toMatchObject({ pdfsRemovidos: 0, rendersRemovidos: 0 });
    expect(storage.objetos.size).toBe(10);
  });

  it("lote cujo storage falha não tem as linhas apagadas; os outros lotes seguem", async () => {
    await t.db.execute(sql`delete from renders`);
    const storage = criarStorageMemoria();
    await semear("a", 600, "2026-08-01T00:00:00Z", storage);
    let chamada = 0;
    const original = storage.remover.bind(storage);
    storage.remover = async (p) => {
      if (++chamada === 1) throw new Error("storage:remove");
      return original(p);
    };
    const r = await executarRetencao({ db: t.db, storage }, AGORA);
    expect(r.lotesFalhos).toBe(1);
    expect(r.rendersRemovidos).toBe(100);
    expect(await contar()).toBe(500);
    expect(storage.objetos.size).toBe(500);

    // Próxima execução (storage saudável) conclui.
    const r2 = await executarRetencao({ db: t.db, storage }, AGORA);
    expect(r2.rendersRemovidos).toBe(500);
    expect(await contar()).toBe(0);
  });

  it("renders sem pdf_path (erros) vencidos são apagados sem chamar o storage", async () => {
    await t.db.execute(sql`
      insert into renders (org_id, canal, status, xml_sha256, layout_versao, motor_versao, duracao_ms, expira_em)
      values (${org}, 'web', 'erro', 'h', 'v', 'm', 1, '2026-08-01T00:00:00Z')`);
    const storage = criarStorageMemoria();
    const r = await executarRetencao({ db: t.db, storage }, AGORA);
    expect(r).toMatchObject({ pdfsRemovidos: 0, rendersRemovidos: 1 });
  });

  it("apaga contadores antigos: api_key_rate > 1 dia, anon_usage > 2 dias, usage_monthly > 13 meses", async () => {
    const [chave] = await t.db
      .insert(s.apiKeys)
      .values({ orgId: org, nome: "k", hashSha256: "h-ret", prefixo: "dfy_live_xxx" })
      .returning();
    await t.db.insert(s.apiKeyRate).values([
      { apiKeyId: chave!.id, minuto: new Date("2026-11-06T10:00:00Z"), quantidade: 1 },
      { apiKeyId: chave!.id, minuto: new Date("2026-11-08T05:00:00Z"), quantidade: 1 },
    ]);
    await t.db.insert(s.anonUsage).values([
      { ipHash: "a", dia: "2026-11-05", quantidade: 1 },
      { ipHash: "b", dia: "2026-11-07", quantidade: 1 },
    ]);
    await t.db.insert(s.usageMonthly).values([
      { orgId: org, periodo: "2025-09", quantidade: 1 },
      { orgId: org, periodo: "2025-10", quantidade: 1 },
    ]);
    await executarRetencao({ db: t.db, storage: criarStorageMemoria() }, AGORA);
    expect(await t.db.select().from(s.apiKeyRate)).toHaveLength(1);
    expect((await t.db.select().from(s.anonUsage)).map((x) => x.ipHash)).toEqual(["b"]);
    expect(
      (await t.db.select().from(s.usageMonthly).where(eq(s.usageMonthly.orgId, org))).map((x) => x.periodo),
    ).toEqual(["2025-10"]);
  });
  it("limpa os contadores antes de processar o backlog de renders", async () => {
    await t.db.execute(sql`delete from renders`);
    await t.db.insert(s.anonUsage).values({ ipHash: "velho", dia: "2020-01-01", quantidade: 1 });
    const storage = criarStorageMemoria();
    await semear("o", 3, "2026-08-01T00:00:00Z", storage);
    let anonAntesDoLote = -1;
    const original = storage.remover.bind(storage);
    storage.remover = async (p) => {
      anonAntesDoLote = (await t.db.select().from(s.anonUsage).where(eq(s.anonUsage.ipHash, "velho"))).length;
      return original(p);
    };
    await executarRetencao({ db: t.db, storage }, AGORA);
    expect(anonAntesDoLote).toBe(0);
  });
});

describe("rota cron", () => {
  const rodar = async () => ({ pdfsRemovidos: 0, rendersRemovidos: 0, lotesFalhos: 0 });
  const req = (auth?: string) =>
    new Request("https://x.test/api/cron/retencao", { headers: auth ? { authorization: auth } : {} });

  it("sem o segredo, com segredo errado ou sem CRON_SECRET configurado → 401", async () => {
    expect((await tratarCron(req(), "s3gredo", rodar)).status).toBe(401);
    expect((await tratarCron(req("Bearer errado!"), "s3gredo", rodar)).status).toBe(401);
    expect((await tratarCron(req("Bearer s3gredo"), undefined, rodar)).status).toBe(401);
    expect((await tratarCron(req("Bearer "), "", rodar)).status).toBe(401);
  });

  it("com o segredo → 200 e o resumo", async () => {
    const r = await tratarCron(req("Bearer s3gredo"), "s3gredo", rodar);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ pdfsRemovidos: 0, rendersRemovidos: 0 });
  });

  it("lote falho → 500", async () => {
    const r = await tratarCron(req("Bearer s3gredo"), "s3gredo", async () => ({
      pdfsRemovidos: 0,
      rendersRemovidos: 0,
      lotesFalhos: 1,
    }));
    expect(r.status).toBe(500);
  });
});
