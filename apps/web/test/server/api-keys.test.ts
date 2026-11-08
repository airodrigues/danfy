import { DanfyError } from "@danfy/core";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../../src/server/db/schema";
import { ErroApp } from "../../src/server/erros-app";
import { autenticarChave, criarChave, listarChaves, revogarChave } from "../../src/server/identity/api-keys";
import { criarBancoDeTeste, linhas, type BancoDeTeste } from "../db/pglite";

let t: BancoDeTeste;
const U = "77777777-7777-4777-8777-777777777777";
let org: string;
let outraOrg: string;

async function erroDe(p: Promise<unknown>): Promise<unknown> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error("esperava rejeiÃ§Ã£o");
}

beforeAll(async () => {
  t = await criarBancoDeTeste();
  await t.db.execute(sql`insert into auth.users (id, email) values (${U}, 'u@exemplo.com')`);
  org = (await t.db.select().from(s.organizations))[0]!.id;
  const [o] = await t.db.insert(s.organizations).values({ nome: "Outra", slug: "outra-org" }).returning();
  outraOrg = o!.id;
});
afterAll(async () => {
  await t.fechar();
});

describe("chaves de API", () => {
  it("formato, prefixo e ausÃªncia da chave em claro no banco", async () => {
    const svc = t.comoServico();
    const k = await criarChave(svc, { orgId: org, nome: "ProduÃ§Ã£o", por: U });
    expect(k.chave).toMatch(/^dfy_live_[0-9A-Za-z]{43}$/);
    expect(k.prefixo).toBe(k.chave.slice(0, 12));
    const dump = JSON.stringify(linhas(await t.db.execute(sql`select * from api_keys`)));
    expect(dump).not.toContain(k.chave);
    expect(dump).toContain(k.prefixo);
  });

  it("nome invÃ¡lido â†’ ErroApp VALIDACAO", async () => {
    const svc = t.comoServico();
    for (const nome of ["", "   ", "x".repeat(61)]) {
      const e = await erroDe(criarChave(svc, { orgId: org, nome, por: U }));
      expect(e).toBeInstanceOf(ErroApp);
      expect((e as ErroApp).codigo).toBe("VALIDACAO");
    }
  });

  it("autentica, e apÃ³s revogar a chamada seguinte falha (sem cache)", async () => {
    const svc = t.comoServico();
    const k = await criarChave(svc, { orgId: org, nome: "A", por: U });
    const id = await autenticarChave(svc, `Bearer ${k.chave}`);
    expect(id).toEqual({ canal: "api", orgId: org, apiKeyId: k.id });
    await revogarChave(svc, { orgId: org, id: k.id });
    const e = await erroDe(autenticarChave(svc, `Bearer ${k.chave}`));
    expect(e).toBeInstanceOf(DanfyError);
    expect((e as DanfyError).codigo).toBe("NAO_AUTENTICADO");
  });

  it("atualiza ultimo_uso_em sem bloquear", async () => {
    const svc = t.comoServico();
    const k = await criarChave(svc, { orgId: org, nome: "Uso", por: U });
    await autenticarChave(svc, `Bearer ${k.chave}`);
    await new Promise((r) => setTimeout(r, 100));
    const l = (await listarChaves(svc, org)).find((x) => x.id === k.id)!;
    expect(l.ultimoUsoEm).toBeInstanceOf(Date);
  });

  it.each([["Basic x"], [null], ["Bearer dfy_live_inexistente"], ["Bearer abc"], [""]])(
    "rejeita %s",
    async (h) => {
      const e = await erroDe(autenticarChave(t.comoServico(), h));
      expect((e as DanfyError).codigo).toBe("NAO_AUTENTICADO");
    },
  );

  it("aceita esquema bearer em minúsculas e rejeita token longo demais", async () => {
    const svc = t.comoServico();
    const k = await criarChave(svc, { orgId: org, nome: "C", por: U });
    await expect(autenticarChave(svc, `bearer ${k.chave}`)).resolves.toMatchObject({ apiKeyId: k.id });
    const e = await erroDe(autenticarChave(svc, `Bearer ${k.chave}${"a".repeat(5000)}`));
    expect((e as DanfyError).codigo).toBe("NAO_AUTENTICADO");
  });

  it("revogar com orgId de outra organizaÃ§Ã£o nÃ£o revoga", async () => {
    const svc = t.comoServico();
    const k = await criarChave(svc, { orgId: org, nome: "B", por: U });
    await revogarChave(svc, { orgId: outraOrg, id: k.id });
    await expect(autenticarChave(svc, `Bearer ${k.chave}`)).resolves.toMatchObject({ apiKeyId: k.id });
    const l = (await listarChaves(svc, org)).find((x) => x.id === k.id)!;
    expect(l.revogadaEm).toBeNull();
    expect(await listarChaves(svc, outraOrg)).toHaveLength(0);
  });
});
