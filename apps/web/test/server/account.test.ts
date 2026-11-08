import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  atualizarOrganizacao,
  atualizarPerfil,
  concluirExclusao,
  exigirOwner,
  excluirConta,
  usuarioSemVinculo,
} from "../../src/server/account";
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

  it("deleteUser com falha passageira: tenta de novo dentro do serviço e conclui", async () => {
    const storage = criarStorageMemoria();
    const deleteUser = vi.fn().mockRejectedValueOnce(new Error("auth fora")).mockResolvedValue(undefined);
    const esperar = vi.fn(async () => {});
    await excluirConta(
      { db: t.db, storage, authAdmin: { deleteUser }, esperar },
      { userId: B, orgId: orgB, confirmacaoEmail: "bia@exemplo.com", emailDaSessao: "bia@exemplo.com" },
    );
    expect(deleteUser).toHaveBeenCalledTimes(2);
    expect(esperar).toHaveBeenCalledTimes(1);
    expect(Object.values(await contagens(orgB, B)).every((x) => x === 0)).toBe(true);
  });

  it("deleteUser falha em todas as tentativas: log com userId; depois concluirExclusao (sem vínculo) termina", async () => {
    const F = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    const { orgId } = await cenario(F, "fa@exemplo.com");
    const storage = criarStorageMemoria();
    const deleteUser = vi.fn().mockRejectedValue(new Error("auth fora"));
    const esperar = vi.fn(async () => {});
    const espiao = vi.spyOn(console, "log").mockImplementation(() => {});
    const p = { userId: F, orgId, confirmacaoEmail: "fa@exemplo.com", emailDaSessao: "fa@exemplo.com" };
    await expect(excluirConta({ db: t.db, storage, authAdmin: { deleteUser }, esperar }, p)).rejects.toThrow("auth fora");
    expect(deleteUser).toHaveBeenCalledTimes(3);
    const logs = espiao.mock.calls.map((c) => String(c[0])).join("\n");
    espiao.mockRestore();
    expect(logs).toContain("exclusao_conta_falhou");
    expect(logs).toContain(F);
    expect(logs).not.toContain("fa@exemplo.com");
    // Org apagada, usuário ainda no Auth: sem vínculo.
    expect(await usuarioSemVinculo(t.db, F)).toBe(true);

    const ok = vi.fn(async () => {});
    // E-mail vazio nunca confirma a exclusão (vazio === vazio).
    await expect(
      concluirExclusao(
        { db: t.db, authAdmin: { deleteUser: ok }, esperar },
        { userId: F, confirmacaoEmail: "", emailDoUsuario: "" },
      ),
    ).rejects.toMatchObject({ codigo: "VALIDACAO" });
    expect(ok).not.toHaveBeenCalled();
    await expect(
      concluirExclusao(
        { db: t.db, authAdmin: { deleteUser: ok }, esperar },
        { userId: F, confirmacaoEmail: "outro@x.com", emailDoUsuario: "fa@exemplo.com" },
      ),
    ).rejects.toMatchObject({ codigo: "CONFIRMACAO_INVALIDA" });
    expect(ok).not.toHaveBeenCalled();
    await concluirExclusao(
      { db: t.db, authAdmin: { deleteUser: ok }, esperar },
      { userId: F, confirmacaoEmail: "FA@exemplo.com", emailDoUsuario: "fa@exemplo.com" },
    );
    expect(ok).toHaveBeenCalledWith(F);
    expect((await t.db.select().from(s.profiles).where(eq(s.profiles.userId, F))).length).toBe(0);
  });

  it("concluirExclusao recusa quem ainda tem organização", async () => {
    const G = "99999999-aaaa-4aaa-8aaa-999999999999";
    await cenario(G, "g@exemplo.com");
    const deleteUser = vi.fn(async () => {});
    await expect(
      concluirExclusao(
        { db: t.db, authAdmin: { deleteUser } },
        { userId: G, confirmacaoEmail: "g@exemplo.com", emailDoUsuario: "g@exemplo.com" },
      ),
    ).rejects.toMatchObject({ codigo: "PROIBIDO" });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("limpa o prefixo de novo depois de apagar a organização (PDF de geração em andamento)", async () => {
    const H = "88888888-bbbb-4bbb-8bbb-888888888888";
    const { orgId } = await cenario(H, "h@exemplo.com");
    const storage = criarStorageMemoria();
    await storage.put(`${orgId}/2026/11/a.pdf`, new Uint8Array([1]));
    const original = storage.removerPrefixo.bind(storage);
    let chamadas = 0;
    storage.removerPrefixo = async (prefixo) => {
      chamadas++;
      await original(prefixo);
      // Uma geração da API em andamento grava um PDF depois da primeira limpeza.
      if (chamadas === 1) await storage.put(`${orgId}/2026/11/tardio.pdf`, new Uint8Array([2]));
    };
    await excluirConta(
      { db: t.db, storage, authAdmin: { deleteUser: vi.fn(async () => {}) } },
      { userId: H, orgId, confirmacaoEmail: "h@exemplo.com", emailDaSessao: "h@exemplo.com" },
    );
    expect(chamadas).toBe(2);
    expect(storage.objetos.size).toBe(0);
  });
});

describe("exigirOwner", () => {
  it("owner passa; membro comum, estranho e org inexistente -> PROIBIDO", async () => {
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
    ).rejects.toMatchObject({ codigo: "PROIBIDO" });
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
