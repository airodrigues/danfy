import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listarAuditoria } from "../../src/server/admin/auditoria";
import { estatisticas } from "../../src/server/admin/stats";
import * as s from "../../src/server/db/schema";
import { alterarSetting, limparCacheSettings } from "../../src/server/settings";
import { criarBancoDeTeste, type BancoDeTeste } from "../db/pglite";

let t: BancoDeTeste;
let org: string;
let org2: string;
const U = "66666666-6666-4666-8666-666666666666";
// 2026-11-08 15:00 UTC = 12:00 BRT
const agora = new Date("2026-11-08T15:00:00Z");

function linha(criadoEm: string, status: "sucesso" | "erro", codigo?: string, orgId = org) {
  return {
    orgId,
    canal: "web" as const,
    status,
    codigoErro: codigo ?? null,
    xmlSha256: "x".repeat(64),
    layoutVersao: "1",
    motorVersao: "1",
    duracaoMs: 10,
    criadoEm: new Date(criadoEm),
    expiraEm: new Date("2027-01-01T00:00:00Z"),
  };
}

beforeAll(async () => {
  t = await criarBancoDeTeste();
  await t.comoAuthAdmin().execute(sql`insert into auth.users (id, email) values (${U}, 'adm@exemplo.com')`);
  org = (await t.db.select().from(s.organizations))[0]!.id;
  const [o2] = await t.db
    .insert(s.organizations)
    .values({ nome: "Outra", slug: "outra" })
    .returning({ id: s.organizations.id });
  org2 = o2!.id;
  await t.db.insert(s.renders).values([
    // 02:00 UTC de 08/11 = 23:00 BRT de 07/11
    linha("2026-11-08T02:00:00Z", "sucesso"),
    linha("2026-11-08T03:00:00Z", "erro", "XML_INVALIDO"), // 00:00 BRT de 08/11
    linha("2026-11-08T14:00:00Z", "sucesso"),
    linha("2026-11-08T14:30:00Z", "erro", "XML_INVALIDO"),
    linha("2026-11-05T12:00:00Z", "erro", "ARQUIVO_GRANDE"),
    linha("2026-09-01T12:00:00Z", "sucesso"), // fora da janela de 30 dias
  ]);
  await t.db.insert(s.usageMonthly).values([
    { orgId: org, periodo: "2026-11", quantidade: 40 },
    { orgId: org2, periodo: "2026-11", quantidade: 90 },
    { orgId: org, periodo: "2026-10", quantidade: 500 },
  ]);
  await t.db.update(s.organizations).set({ limiteMensalOverride: 1000 }).where(sql`id = ${org2}`);
  await t.db.insert(s.quotaRequests).values([
    { orgId: org, userId: U, volumeMensalEstimado: 10, uso: "web", status: "aberto" },
    { orgId: org2, userId: U, volumeMensalEstimado: 10, uso: "web", status: "atendido" },
  ]);
});
afterAll(async () => {
  await t.fechar();
});

describe("estatisticas", () => {
  it("agrupa em 30 dias de Brasília, com 02:00 UTC no dia anterior", async () => {
    const r = await estatisticas(t.comoServico(), agora);
    expect(r.porDia).toHaveLength(30);
    expect(r.porDia[29]).toEqual({ dia: "2026-11-08", sucesso: 1, erro: 2 });
    expect(r.porDia[28]).toEqual({ dia: "2026-11-07", sucesso: 1, erro: 0 });
    expect(r.porDia[0]!.dia).toBe("2026-10-10");
    expect(r.porDia.find((d) => d.dia === "2026-11-05")).toEqual({ dia: "2026-11-05", sucesso: 0, erro: 1 });
    expect(r.porDia.reduce((a, d) => a + d.sucesso + d.erro, 0)).toBe(5);
  });

  it("conta erros por código, do maior para o menor", async () => {
    const r = await estatisticas(t.comoServico(), agora);
    expect(r.errosPorCodigo).toEqual([
      { codigo: "XML_INVALIDO", total: 2 },
      { codigo: "ARQUIVO_GRANDE", total: 1 },
    ]);
  });

  it("maiores organizações do mês usam o override ou o limite global", async () => {
    const r = await estatisticas(t.comoServico(), agora);
    expect(r.maioresOrgs).toEqual([
      { orgId: org2, nome: "Outra", usado: 90, limite: 1000 },
      { orgId: org, nome: expect.any(String), usado: 40, limite: 100 },
    ]);
  });

  it("pedidos abertos", async () => {
    expect((await estatisticas(t.comoServico(), agora)).pedidosAbertos).toBe(1);
  });
});

describe("listarAuditoria", () => {
  it("lista do mais novo ao mais antigo com alvo, nome do admin e cursor", async () => {
    limparCacheSettings();
    await t.db.update(s.profiles).set({ nome: "Admin Um", isPlatformAdmin: true }).where(sql`user_id = ${U}`);
    const db = t.comoServico();
    await alterarSetting(db, { chave: "retencao_dias", valor: 30, por: U });
    await alterarSetting(db, { chave: "anon_limite_diario", valor: 5, por: U });
    await t.db.insert(s.settingsAudit).values({
      alvo: org2,
      chave: "limite_mensal_override",
      valorDe: null,
      valorPara: 1000,
      alteradoPor: U,
    });
    const p1 = await listarAuditoria(db, { limite: 2 });
    expect(p1.itens).toHaveLength(2);
    expect(p1.proximo).not.toBeNull();
    const p2 = await listarAuditoria(db, { limite: 2, cursor: p1.proximo! });
    expect(p2.itens).toHaveLength(1);
    expect(p2.proximo).toBeNull();
    const todos = [...p1.itens, ...p2.itens];
    expect(new Set(todos.map((i) => i.id)).size).toBe(3);
    const tempos = todos.map((i) => i.alteradoEm.getTime());
    expect(tempos).toEqual([...tempos].sort((a, b) => b - a));
    const deOrg = todos.find((i) => i.chave === "limite_mensal_override")!;
    expect(deOrg).toMatchObject({ alvo: "Outra", valorPara: 1000, quem: "Admin Um" });
    expect(todos.find((i) => i.chave === "retencao_dias")).toMatchObject({ alvo: null, valorDe: 90, valorPara: 30 });
  });

  it("cursor inválido é VALIDACAO", async () => {
    await expect(listarAuditoria(t.comoServico(), { cursor: "lixo" })).rejects.toMatchObject({ codigo: "VALIDACAO" });
  });
});
