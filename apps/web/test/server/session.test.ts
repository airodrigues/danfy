import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { memberships, profiles } from "../../src/server/db/schema";
import { tratarCallback } from "../../src/server/auth/callback";
import { proximoSeguro } from "../../src/server/auth/proximo";
import { criarResolverSessao, type SupabaseAuthLike } from "../../src/server/identity/session-supabase";
import { criarBancoDeTeste, type BancoDeTeste } from "../db/pglite";

const U = "00000000-0000-4000-8000-0000000000a1";
let t: BancoDeTeste;
let org: string;

function supabase(user: { id: string; email?: string } | null, nivel: string | null = "aal1"): SupabaseAuthLike {
  return {
    auth: {
      getUser: async () => ({ data: { user }, error: user ? null : { message: "sem sessao" } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: nivel }, error: null }) },
    },
  };
}

beforeAll(async () => {
  t = await criarBancoDeTeste();
  await t.comoAuthAdmin().execute(sql`insert into auth.users (id, email) values (${U}, 'a@exemplo.com')`);
  org = (await t.db.select().from(memberships).where(eq(memberships.userId, U)))[0]!.orgId;
});
afterAll(() => t.fechar());

describe("criarResolverSessao", () => {
  it("usuário com membership vira Sessao com orgId e isAdmin false", async () => {
    const r = criarResolverSessao({ supabase: () => supabase({ id: U, email: "a@exemplo.com" }), db: t.comoServico() });
    expect(await r()).toEqual({ userId: U, orgId: org, email: "a@exemplo.com", isAdmin: false, aal: "aal1" });
  });

  it("getUser sem usuário → null (e não consulta o banco)", async () => {
    const db = t.comoServico();
    const spy = vi.spyOn(db, "select");
    expect(await criarResolverSessao({ supabase: () => supabase(null), db })()).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  it("getUser que lança → null", async () => {
    const quebrado: SupabaseAuthLike = {
      auth: { ...supabase(null).auth, getUser: async () => Promise.reject(new Error("rede")) },
    };
    expect(await criarResolverSessao({ supabase: () => quebrado, db: t.comoServico() })()).toBeNull();
  });

  it("aal2 é refletido", async () => {
    const r = criarResolverSessao({
      supabase: () => supabase({ id: U, email: "a@exemplo.com" }, "aal2"),
      db: t.comoServico(),
    });
    expect((await r())?.aal).toBe("aal2");
  });

  it("administrador da plataforma vem de profiles", async () => {
    await t.db.update(profiles).set({ isPlatformAdmin: true }).where(eq(profiles.userId, U));
    const r = criarResolverSessao({ supabase: () => supabase({ id: U, email: "a@exemplo.com" }), db: t.comoServico() });
    expect((await r())?.isAdmin).toBe(true);
    await t.db.update(profiles).set({ isPlatformAdmin: false }).where(eq(profiles.userId, U));
  });

  it("com várias memberships escolhe a de dono", async () => {
    const outra = (await t.db.execute(sql`insert into organizations (nome, slug) values ('outra', 'outra') returning id`)) as unknown as {
      rows: { id: string }[];
    };
    const outraId = outra.rows[0]!.id;
    await t.db.insert(memberships).values({ orgId: outraId, userId: U, papel: "member" });
    const r = criarResolverSessao({ supabase: () => supabase({ id: U, email: "a@exemplo.com" }), db: t.comoServico() });
    expect((await r())?.orgId).toBe(org);
    await t.db.delete(memberships).where(eq(memberships.orgId, outraId));
  });

  it("usuário sem organização → null", async () => {
    const r = criarResolverSessao({
      supabase: () => supabase({ id: "00000000-0000-4000-8000-0000000000ff" }),
      db: t.comoServico(),
    });
    expect(await r()).toBeNull();
  });
});

describe("proximoSeguro", () => {
  it.each([
    ["/pt/app", "/pt/app"],
    ["/en/app?conta=nova", "/en/app?conta=nova"],
    ["https://evil.com", "/pt/app"],
    ["//evil.com", "/pt/app"],
    ["/\\evil.com", "/pt/app"],
    ["/%2F%2Fevil.com", "/pt/app"],
    ["/.//evil.com", "/pt/app"],
    ["/%5Cevil.com", "/pt/app"],
    ["/pt/app#frag", "/pt/app"],
    ["javascript:alert(1)", "/pt/app"],
    ["", "/pt/app"],
    [null, "/pt/app"],
  ])("%s → %s", (entrada, esperado) => {
    expect(proximoSeguro(entrada)).toBe(esperado);
  });
});

describe("tratarCallback", () => {
  const trocar = vi.fn(async (code: string) => code === "bom");
  const otp = vi.fn<(hash: string, tipo: string) => Promise<boolean>>(async (hash) => hash === "hash-bom");
  const deps = { trocarCodigo: trocar, verificarOtp: otp };
  it("next=https://evil.com redireciona para /pt/app", async () => {
    const r = await tratarCallback(new Request("https://danfy.test/auth/callback?code=bom&next=https://evil.com"), deps);
    expect(r.status).toBe(307);
    expect(new URL(r.headers.get("location")!).pathname).toBe("/pt/app");
    expect(new URL(r.headers.get("location")!).origin).toBe("https://danfy.test");
  });
  it("code válido segue para next relativo", async () => {
    const r = await tratarCallback(new Request("https://danfy.test/auth/callback?code=bom&next=/en/app"), deps);
    expect(new URL(r.headers.get("location")!).pathname).toBe("/en/app");
  });
  it("token_hash válido (recovery) cria a sessão por verifyOtp e segue para next", async () => {
    otp.mockClear();
    const r = await tratarCallback(
      new Request("https://danfy.test/auth/callback?token_hash=hash-bom&type=recovery&next=/en/reset-password/new"),
      deps,
    );
    expect(otp).toHaveBeenCalledWith("hash-bom", "recovery");
    expect(trocar).not.toHaveBeenCalledWith("hash-bom");
    expect(new URL(r.headers.get("location")!).pathname).toBe("/en/reset-password/new");
  });
  it("token_hash inválido ou expirado volta para entrar com erro", async () => {
    const r = await tratarCallback(
      new Request("https://danfy.test/auth/callback?token_hash=expirado&type=signup&next=/en/app"),
      deps,
    );
    const loc = new URL(r.headers.get("location")!);
    expect(loc.pathname).toBe("/en/sign-in");
    expect(loc.searchParams.get("erro")).toBe("callback");
  });
  it("type desconhecido não chega ao verifyOtp", async () => {
    otp.mockClear();
    const r = await tratarCallback(new Request("https://danfy.test/auth/callback?token_hash=hash-bom&type=admin"), deps);
    expect(otp).not.toHaveBeenCalled();
    expect(new URL(r.headers.get("location")!).pathname).toBe("/pt/entrar");
  });
  it("code inválido ou ausente vai para entrar com erro, no idioma do next", async () => {
    const r = await tratarCallback(new Request("https://danfy.test/auth/callback?code=ruim&next=/en/app"), deps);
    const loc = new URL(r.headers.get("location")!);
    expect(loc.pathname).toBe("/en/sign-in");
    expect(loc.searchParams.get("erro")).toBe("callback");
    const sem = await tratarCallback(new Request("https://danfy.test/auth/callback"), deps);
    expect(new URL(sem.headers.get("location")!).pathname).toBe("/pt/entrar");
  });
});
