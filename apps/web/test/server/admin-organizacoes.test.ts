import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  aplicarLimiteEspecial,
  atenderPedidoAdmin,
  buscarOrganizacoes,
  listarPedidos,
  recusarPedidoAdmin,
} from "../../src/server/admin/organizacoes";
import * as s from "../../src/server/db/schema";
import type { Sessao } from "../../src/server/identity/session";
import { alterarSetting, limparCacheSettings } from "../../src/server/settings";
import { criarBancoDeTeste, type BancoDeTeste } from "../db/pglite";

let t: BancoDeTeste;
let orgA: string;
let orgB: string;
const UA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const UB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ADM = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const agora = new Date("2026-11-08T15:00:00Z");
const admin: Sessao = { userId: ADM, orgId: "x", email: "adm@exemplo.com", isAdmin: true, aal: "aal2" };

beforeAll(async () => {
  t = await criarBancoDeTeste();
  const auth = t.comoAuthAdmin();
  await auth.execute(sql`insert into auth.users (id, email) values (${UA}, 'maria.silva@empresa.com')`);
  await auth.execute(sql`insert into auth.users (id, email) values (${UB}, 'joao@outra.com')`);
  await auth.execute(sql`insert into auth.users (id, email) values (${ADM}, 'adm@exemplo.com')`);
  // O gatilho de cadastro já cria uma organização (e o vínculo de dono) por usuário.
  const dono = async (u: string) =>
    (await t.db.select().from(s.memberships).where(eq(s.memberships.userId, u)))[0]!.orgId;
  orgA = await dono(UA);
  orgB = await dono(UB);
  await t.db.update(s.organizations).set({ nome: "Alfa", slug: "alfa" }).where(eq(s.organizations.id, orgA));
  await t.db
    .update(s.organizations)
    .set({ nome: "Beta 100%_Ltda", slug: "beta-ltda", limiteMensalOverride: 500 })
    .where(eq(s.organizations.id, orgB));
  await t.db.insert(s.usageMonthly).values({ orgId: orgA, periodo: "2026-11", quantidade: 7 });
});
afterAll(async () => {
  await t.fechar();
});
beforeEach(() => limparCacheSettings());

describe("buscarOrganizacoes", () => {
  it("encontra a org por parte do e-mail do dono (sem diferenciar maiúsculas)", async () => {
    const r = await buscarOrganizacoes(t.comoServico(), "SILVA@emp", agora);
    expect(r.map((o) => o.id)).toEqual([orgA]);
    expect(r[0]).toMatchObject({ emailDono: "maria.silva@empresa.com", usado: 7 });
  });

  it("encontra por nome e por slug", async () => {
    expect((await buscarOrganizacoes(t.comoServico(), "alfa", agora)).map((o) => o.id)).toEqual([orgA]);
    expect((await buscarOrganizacoes(t.comoServico(), "beta-ltda", agora)).map((o) => o.id)).toEqual([orgB]);
  });

  it("curingas do LIKE são literais", async () => {
    expect((await buscarOrganizacoes(t.comoServico(), "%", agora)).map((o) => o.id)).toEqual([orgB]);
    expect((await buscarOrganizacoes(t.comoServico(), "_", agora)).map((o) => o.id)).toEqual([orgB]);
    expect(await buscarOrganizacoes(t.comoServico(), "zzz", agora)).toEqual([]);
  });

  it("limiteEfetivo é o override quando existe, senão o global", async () => {
    await alterarSetting(t.db, { chave: "gratis_limite_mensal", valor: 123, por: ADM });
    const r = await buscarOrganizacoes(t.comoServico(), "", agora);
    expect(r.find((o) => o.id === orgA)).toMatchObject({ override: null, limiteEfetivo: 123 });
    expect(r.find((o) => o.id === orgB)).toMatchObject({ override: 500, limiteEfetivo: 500 });
  });

  it("devolve no máximo 50", async () => {
    await t.db
      .insert(s.organizations)
      .values(Array.from({ length: 55 }, (_, i) => ({ nome: `X${i}`, slug: `x-${i}` })));
    expect(await buscarOrganizacoes(t.comoServico(), "", agora)).toHaveLength(50);
    expect(await buscarOrganizacoes(t.comoServico(), "x-", agora)).toHaveLength(50);
  });
});

describe("ações de admin", () => {
  const naoAdmin: Sessao = { ...admin, isAdmin: false };
  const aal1: Sessao = { ...admin, aal: "aal1" };

  it("não admin, aal1 ou sem sessão: PROIBIDO e nada muda", async () => {
    const antes = await t.db.select().from(s.settingsAudit);
    for (const sessao of [naoAdmin, aal1, null]) {
      await expect(aplicarLimiteEspecial(t.db, sessao, { orgId: orgA, limite: 9 })).rejects.toMatchObject({
        codigo: "PROIBIDO",
      });
      await expect(recusarPedidoAdmin(t.db, sessao, { id: orgA })).rejects.toMatchObject({ codigo: "PROIBIDO" });
      await expect(atenderPedidoAdmin(t.db, sessao, { id: orgA, limite: 9 })).rejects.toMatchObject({
        codigo: "PROIBIDO",
      });
    }
    const [o] = await t.db.select().from(s.organizations).where(sql`id = ${orgA}`);
    expect(o!.limiteMensalOverride).toBeNull();
    expect(await t.db.select().from(s.settingsAudit)).toHaveLength(antes.length);
  });

  it("admin define e remove o limite especial, com validação", async () => {
    await aplicarLimiteEspecial(t.db, admin, { orgId: orgA, limite: 900 });
    expect((await buscarOrganizacoes(t.comoServico(), "alfa", agora))[0]).toMatchObject({
      override: 900,
      limiteEfetivo: 900,
    });
    await aplicarLimiteEspecial(t.db, admin, { orgId: orgA, limite: null });
    expect((await buscarOrganizacoes(t.comoServico(), "alfa", agora))[0]!.override).toBeNull();
    await expect(aplicarLimiteEspecial(t.db, admin, { orgId: orgA, limite: -1 })).rejects.toMatchObject({
      codigo: "VALIDACAO",
    });
  });

  it("pedidos: lista por status, atende e recusa", async () => {
    const [p1] = await t.db
      .insert(s.quotaRequests)
      .values({ orgId: orgA, userId: UA, volumeMensalEstimado: 250, uso: "api", telefone: "11 99999-0000" })
      .returning({ id: s.quotaRequests.id });
    const [p2] = await t.db
      .insert(s.quotaRequests)
      .values({ orgId: orgB, userId: UB, volumeMensalEstimado: 10, uso: "web" })
      .returning({ id: s.quotaRequests.id });
    const abertos = await listarPedidos(t.comoServico(), "aberto", agora);
    expect(abertos.map((p) => p.id).sort()).toEqual([p1!.id, p2!.id].sort());
    expect(abertos.find((p) => p.id === p1!.id)).toMatchObject({
      orgNome: "Alfa",
      email: "maria.silva@empresa.com",
      telefone: "11 99999-0000",
      usado: 7,
      volumeMensalEstimado: 250,
    });
    await atenderPedidoAdmin(t.db, admin, { id: p1!.id, limite: 300 });
    await recusarPedidoAdmin(t.db, admin, { id: p2!.id, motivo: "sem justificativa" });
    expect(await listarPedidos(t.comoServico(), "aberto", agora)).toHaveLength(0);
    expect((await listarPedidos(t.comoServico(), "atendido", agora))[0]).toMatchObject({ limiteAplicado: 300 });
    expect((await listarPedidos(t.comoServico(), "recusado", agora)).map((p) => p.id)).toEqual([p2!.id]);
    expect(await listarPedidos(t.comoServico(), "todos", agora)).toHaveLength(2);
    expect((await buscarOrganizacoes(t.comoServico(), "alfa", agora))[0]!.override).toBe(300);
    await expect(recusarPedidoAdmin(t.db, admin, { id: p1!.id })).rejects.toMatchObject({ codigo: "VALIDACAO" });
    // motivo gravado (aparado) ou nulo
    const recusados = await listarPedidos(t.comoServico(), "recusado", agora);
    expect(recusados.find((p) => p.id === p2!.id)!.motivoRecusa).toBe("sem justificativa");
  });

  it("recusar sem motivo (ou só espaços) grava null; motivo acima de 500 é rejeitado", async () => {
    await t.db.delete(s.quotaRequests);
    const novo = async (org: string, u: string) =>
      (
        await t.db
          .insert(s.quotaRequests)
          .values({ orgId: org, userId: u, volumeMensalEstimado: 5, uso: "web" })
          .returning({ id: s.quotaRequests.id })
      )[0]!.id;
    const a = await novo(orgA, UA);
    await expect(recusarPedidoAdmin(t.db, admin, { id: a, motivo: "x".repeat(501) })).rejects.toMatchObject({
      codigo: "VALIDACAO",
    });
    expect(await listarPedidos(t.comoServico(), "aberto", agora)).toHaveLength(1);
    await recusarPedidoAdmin(t.db, admin, { id: a, motivo: "   " });
    expect((await listarPedidos(t.comoServico(), "recusado", agora))[0]!.motivoRecusa).toBeNull();
    const b = await novo(orgA, UA);
    await recusarPedidoAdmin(t.db, admin, { id: b, motivo: "  fora do escopo  " });
    expect((await listarPedidos(t.comoServico(), "recusado", agora)).find((p) => p.id === b)!.motivoRecusa).toBe(
      "fora do escopo",
    );
  });

  it("id malformado e limite inválido: VALIDACAO sem vazar erro do Postgres e sem efeito", async () => {
    const antes = await t.db.select().from(s.settingsAudit);
    const [oAntes] = await t.db.select().from(s.organizations).where(sql`id = ${orgA}`);
    for (const id of ["nao-e-uuid", "", "1; drop table x"]) {
      await expect(aplicarLimiteEspecial(t.db, admin, { orgId: id, limite: 5 })).rejects.toMatchObject({
        codigo: "VALIDACAO",
        campo: "orgId",
      });
      await expect(atenderPedidoAdmin(t.db, admin, { id, limite: 5 })).rejects.toMatchObject({ codigo: "VALIDACAO" });
      await expect(recusarPedidoAdmin(t.db, admin, { id })).rejects.toMatchObject({ codigo: "VALIDACAO" });
    }
    for (const limite of [1.5, -1, 1_000_001, Number.NaN, "9" as unknown as number]) {
      await expect(aplicarLimiteEspecial(t.db, admin, { orgId: orgA, limite })).rejects.toMatchObject({
        codigo: "VALIDACAO",
        campo: "limite",
      });
      await expect(atenderPedidoAdmin(t.db, admin, { id: orgA, limite })).rejects.toMatchObject({
        codigo: "VALIDACAO",
        campo: "limite",
      });
    }
    const [o] = await t.db.select().from(s.organizations).where(sql`id = ${orgA}`);
    expect(o!.limiteMensalOverride).toBe(oAntes!.limiteMensalOverride);
    expect(await t.db.select().from(s.settingsAudit)).toHaveLength(antes.length);
  });
});
