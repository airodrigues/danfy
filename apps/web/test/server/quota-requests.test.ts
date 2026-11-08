import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../../src/server/db/schema";
import { criarEnviadorMemoria, type EnviadorEmail } from "../../src/server/email";
import { ErroApp } from "../../src/server/erros-app";
import { atenderPedido, criarPedido, pedidoAberto, recusarPedido } from "../../src/server/quota-requests";
import { criarBancoDeTeste, type BancoDeTeste } from "../db/pglite";

let t: BancoDeTeste;
const U = "55555555-5555-4555-8555-555555555555";
let org: string;
const base = () => ({ orgId: org, userId: U, volumeMensalEstimado: 2500, uso: "api" as const });

beforeAll(async () => {
  t = await criarBancoDeTeste();
  await t.db.execute(sql`insert into auth.users (id, email) values (${U}, 'u@exemplo.com')`);
  org = (await t.db.select().from(s.organizations))[0]!.id;
});
afterAll(async () => {
  await t.fechar();
});

describe("pedido de limite", () => {
  it("grava o pedido e envia 1 e-mail com o volume", async () => {
    const email = criarEnviadorMemoria();
    const { id } = await criarPedido(
      t.db,
      email,
      { ...base(), telefone: "+55 (11) 99999-0000", mensagem: "Preciso" },
      "adm@exemplo.com",
    );
    const [row] = await t.db.select().from(s.quotaRequests).where(eq(s.quotaRequests.id, id));
    expect(row?.status).toBe("aberto");
    expect(row?.volumeMensalEstimado).toBe(2500);
    expect(email.enviados).toHaveLength(1);
    const m = email.enviados[0]!;
    expect(m.para).toBe("adm@exemplo.com");
    expect(m.assunto).toMatch(/^Danfy — pedido de limite: /);
    expect(m.texto).toContain("2500");
    expect(m.texto).toContain("+55 (11) 99999-0000");
    expect(m.texto).toContain("/pt/admin/pedidos");
    expect((await pedidoAberto(t.db, org))?.id).toBe(id);
  });

  it("segundo pedido aberto da mesma org -> PEDIDO_JA_ABERTO", async () => {
    const email = criarEnviadorMemoria();
    await expect(criarPedido(t.db, email, base(), "adm@exemplo.com")).rejects.toMatchObject({
      codigo: "PEDIDO_JA_ABERTO",
    });
    expect(email.enviados).toHaveLength(0);
  });

  it("valida volume, uso, telefone e mensagem", async () => {
    const email = criarEnviadorMemoria();
    for (const p of [
      { ...base(), volumeMensalEstimado: 0 },
      { ...base(), volumeMensalEstimado: 10_000_001 },
      { ...base(), volumeMensalEstimado: 1.5 },
      { ...base(), uso: "x" as never },
      { ...base(), telefone: "abc" },
      { ...base(), telefone: "1".repeat(31) },
      { ...base(), mensagem: "m".repeat(1001) },
    ]) {
      await expect(criarPedido(t.db, email, p, "a@b.c")).rejects.toBeInstanceOf(ErroApp);
    }
  });

  it("recusar marca recusado; pedido já resolvido não é resolvido de novo", async () => {
    const aberto = (await pedidoAberto(t.db, org))!;
    await recusarPedido(t.db, { id: aberto.id, por: U });
    const [row] = await t.db.select().from(s.quotaRequests).where(eq(s.quotaRequests.id, aberto.id));
    expect(row?.status).toBe("recusado");
    expect(row?.resolvidoPor).toBe(U);
    expect(await pedidoAberto(t.db, org)).toBeNull();
    await expect(recusarPedido(t.db, { id: aberto.id, por: U })).rejects.toMatchObject({ codigo: "VALIDACAO" });
    await expect(atenderPedido(t.db, { id: aberto.id, limite: 10, por: U })).rejects.toMatchObject({
      codigo: "VALIDACAO",
    });
  });

  it("e-mail que falha não desfaz o pedido", async () => {
    const quebrado: EnviadorEmail = { enviar: async () => Promise.reject(new Error("fora do ar")) };
    const { id } = await criarPedido(t.db, quebrado, base(), "adm@exemplo.com");
    expect((await pedidoAberto(t.db, org))?.id).toBe(id);
  });

  it("atender com 500: override, status e 1 linha de auditoria", async () => {
    const aberto = (await pedidoAberto(t.db, org))!;
    const antes = (await t.db.select().from(s.settingsAudit)).length;
    await atenderPedido(t.db, { id: aberto.id, limite: 500, por: U });
    const [o] = await t.db.select().from(s.organizations).where(eq(s.organizations.id, org));
    expect(o?.limiteMensalOverride).toBe(500);
    const [row] = await t.db.select().from(s.quotaRequests).where(eq(s.quotaRequests.id, aberto.id));
    expect(row).toMatchObject({ status: "atendido", limiteAplicado: 500, resolvidoPor: U });
    expect((await t.db.select().from(s.settingsAudit)).length - antes).toBe(1);
  });

  it("atender com limite inválido deixa o pedido aberto", async () => {
    await criarPedido(t.db, criarEnviadorMemoria(), base(), "a@b.c");
    const aberto = (await pedidoAberto(t.db, org))!;
    await expect(atenderPedido(t.db, { id: aberto.id, limite: -1, por: U })).rejects.toBeInstanceOf(ErroApp);
    expect((await pedidoAberto(t.db, org))?.id).toBe(aberto.id);
  });
});
