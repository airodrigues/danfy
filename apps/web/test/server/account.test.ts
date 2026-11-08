import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { atualizarOrganizacao, atualizarPerfil, exigirOwner, excluirConta } from "../../src/server/account";
import * as s from "../../src/server/db/schema";
import { criarChave } from "../../src/server/identity/api-keys";
import { criarStorageMemoria } from "../../src/server/storage";
import { criarBancoDeTeste, type BancoDeTeste } from "../db/pglite";

let t: BancoDeTeste;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const EMAIL = "Ana@Exemplo.com";
let orgA: string;
let orgB: string;

async function cenario(userId: string, email: string) {
  await t.db.execute(sql`insert into auth.users (id, email) values (${userId}, ${email})`);
  const [m] = await t.db.select().from(s.memberships).where(eq(s.memberships.userId, userId));
  const orgId = m!.orgId;
  const [r] = await t.db
    .insert(s.renders)
    .values({
      orgId,
      userId,
      canal: "web",
      status: "sucesso",
      xmlSha256: "a".repeat(64),
      layoutVersao: "1",
      motorVersao: "1",
      duracaoMs: 5,
      expiraEm: new Date(Date.now() + 1e9),
    })
    .returning();
  await criarChave(t.db, { orgId, nome: "k", por: userId });
  await t.db.insert(s.quotaRequests).values({ orgId, userId, volumeMensalEstimado: 10, uso: "api" });
  await t.db.insert(s.usageMonthly).values({ orgId, periodo: "2026-11", quantidade: 3 });
  await t.db.insert(s.settingsAudit).values({ alvo: orgId, chave: "limite", alteradoPor: userId });
  return { orgId, renderId: r!.id };
}

beforeAll(async () => {
  t = await criarBancoDeTeste();
  orgA = (await cenario(A, EMAIL)).orgId;
  orgB = (await cenario(B, "bia@exemplo.com")).orgId;
});
afterAll(async () => {
  await t.fechar();
});

async function contagens(orgId: string, userId: string) {
  const n = async (q: Promise<unknown[]>) => (await q).length;
  return {
    org: await n(t.db.select().from(s.organizations).where(eq(s.organizations.id, orgId))),
    renders: await n(t.db.select().from(s.renders).where(eq(s.renders.orgId, orgId))),
    chaves: await n(t.db.select().from(s.apiKeys).where(eq(s.apiKeys.orgId, orgId))),
    pedidos: await n(t.db.select().from(s.quotaRequests).where(eq(s.quotaRequests.orgId, orgId))),
    uso: await n(t.db.select().from(s.usageMonthly).where(eq(s.usageMonthly.orgId, orgId))),
    vinculos: await n(t.db.select().from(s.memberships).where(eq(s.memberships.orgId, orgId))),
    perfil: await n(t.db.select().from(s.profiles).where(eq(s.profiles.userId, userId))),
    auditoria: await n(t.db.select().from(s.settingsAudit).where(eq(s.settingsAudit.alvo, orgId))),
  };
}

describe("excluirConta", () => {
  it("confirmação errada -> CONFIRMACAO_INVALIDA e nada é apagado", async () => {
    const storage = criarStorageMemoria();
    await storage.put(`${orgA}/2026/11/x.pdf`, new Uint8Array([1]));
    const deleteUser = vi.fn(async () => {});
    await expect(
      excluirConta(
        { db: t.db, storage, authAdmin: { deleteUser } },
        { userId: A, orgId: orgA, confirmacaoEmail: "outra@exemplo.com", emailDaSessao: EMAIL },
      ),
    ).rejects.toMatchObject({ codigo: "CONFIRMACAO_INVALIDA" });
    expect(storage.objetos.size).toBe(1);
    expect(deleteUser).not.toHaveBeenCalled();
    expect(Object.values(await contagens(orgA, A)).every((x) => x === 1)).toBe(true);
  });

  it("apaga tudo da organização, os PDFs e chama deleteUser uma vez (sem diferenciar maiúsculas)", async () => {
    const storage = criarStorageMemoria();
    await storage.put(`${orgA}/2026/11/x.pdf`, new Uint8Array([1]));
    await storage.put(`${orgA}/2026/10/y.pdf`, new Uint8Array([1]));
    await storage.put(`${orgB}/2026/11/z.pdf`, new Uint8Array([1]));
    const deleteUser = vi.fn(async () => {});
    await excluirConta(
      { db: t.db, storage, authAdmin: { deleteUser } },
      { userId: A, orgId: orgA, confirmacaoEmail: " ana@exemplo.COM ", emailDaSessao: EMAIL },
    );
    expect(Object.values(await contagens(orgA, A)).every((x) => x === 0)).toBe(true);
    expect([...storage.objetos.keys()]).toEqual([`${orgB}/2026/11/z.pdf`]);
    expect(deleteUser).toHaveBeenCalledTimes(1);
    expect(deleteUser).toHaveBeenCalledWith(A);
    // Outra organização intacta.
    expect(Object.values(await contagens(orgB, B)).every((x) => x === 1)).toBe(true);
  });

  it("deleteUser falhando na primeira vez: a segunda chamada conclui", async () => {
    const storage = criarStorageMemoria();
    const deleteUser = vi.fn().mockRejectedValueOnce(new Error("auth fora")).mockResolvedValue(undefined);
    const p = { userId: B, orgId: orgB, confirmacaoEmail: "bia@exemplo.com", emailDaSessao: "bia@exemplo.com" };
    await expect(excluirConta({ db: t.db, storage, authAdmin: { deleteUser } }, p)).rejects.toThrow("auth fora");
    await expect(excluirConta({ db: t.db, storage, authAdmin: { deleteUser } }, p)).resolves.toBeUndefined();
    expect(deleteUser).toHaveBeenCalledTimes(2);
    expect(Object.values(await contagens(orgB, B)).every((x) => x === 0)).toBe(true);
  });
});

describe("exigirOwner", () => {
  it("owner passa; membro comum e estranho -> PROIBIDO; org já apagada passa (repetição)", async () => {
    const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    await t.db.execute(sql`insert into auth.users (id, email) values (${C}, 'c@exemplo.com'), (${D}, 'd@exemplo.com')`);
    const [mc] = await t.db.select().from(s.memberships).where(eq(s.memberships.userId, C));
    await expect(exigirOwner(t.db, { orgId: mc!.orgId, userId: C })).resolves.toBeUndefined();
    await t.db.update(s.memberships).set({ papel: "member" }).where(eq(s.memberships.userId, C));
    await expect(exigirOwner(t.db, { orgId: mc!.orgId, userId: C })).rejects.toMatchObject({ codigo: "PROIBIDO" });
    await expect(exigirOwner(t.db, { orgId: mc!.orgId, userId: D })).rejects.toMatchObject({ codigo: "PROIBIDO" });
    await expect(
      exigirOwner(t.db, { orgId: "99999999-9999-4999-8999-999999999999", userId: D }),
    ).resolves.toBeUndefined();
  });
});

describe("atualizarOrganizacao e atualizarPerfil", () => {
  it("grava valores válidos e rejeita nome vazio/longo e idioma fora de pt|en", async () => {
    const E = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    await t.db.execute(sql`insert into auth.users (id, email) values (${E}, 'e@exemplo.com')`);
    const [m] = await t.db.select().from(s.memberships).where(eq(s.memberships.userId, E));
    const orgId = m!.orgId;
    await atualizarOrganizacao(t.db, { orgId, nome: "  Acme  ", canhotoPadrao: true, idiomaPadrao: "en" });
    const [o] = await t.db.select().from(s.organizations).where(eq(s.organizations.id, orgId));
    expect(o).toMatchObject({ nome: "Acme", canhotoPadrao: true, idiomaPadrao: "en" });
    for (const nome of ["", "   ", "x".repeat(81)]) {
      await expect(atualizarOrganizacao(t.db, { orgId, nome, canhotoPadrao: false, idiomaPadrao: "pt" })).rejects.toMatchObject({ codigo: "VALIDACAO" });
    }
    await expect(atualizarOrganizacao(t.db, { orgId, nome: "A", canhotoPadrao: false, idiomaPadrao: "fr" })).rejects.toMatchObject({ codigo: "VALIDACAO" });

    await atualizarPerfil(t.db, { userId: E, nome: " Eva ", idioma: "en" });
    expect((await t.db.select().from(s.profiles).where(eq(s.profiles.userId, E)))[0]).toMatchObject({ nome: "Eva", idioma: "en" });
    await atualizarPerfil(t.db, { userId: E, nome: "", idioma: "pt" });
    expect((await t.db.select().from(s.profiles).where(eq(s.profiles.userId, E)))[0]).toMatchObject({ nome: null, idioma: "pt" });
    await expect(atualizarPerfil(t.db, { userId: E, nome: "x".repeat(81), idioma: "pt" })).rejects.toMatchObject({ codigo: "VALIDACAO" });
    await expect(atualizarPerfil(t.db, { userId: E, nome: "", idioma: "es" })).rejects.toMatchObject({ codigo: "VALIDACAO" });
  });
});
