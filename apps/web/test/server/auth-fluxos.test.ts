import { DanfyError } from "@danfy/core";
import { describe, expect, it, vi } from "vitest";
import { cadastrarUsuario, recuperarSenha, type AuthFluxoDeps } from "../../src/server/auth/fluxos";

function montar(sobre: Partial<AuthFluxoDeps> = {}) {
  const signUp = vi.fn<AuthFluxoDeps["signUp"]>(async () => ({ error: null }));
  const resetPasswordForEmail = vi.fn<AuthFluxoDeps["resetPasswordForEmail"]>(async () => ({ error: null }));
  const deps: AuthFluxoDeps = {
    turnstile: async () => {},
    signUp,
    resetPasswordForEmail,
    siteUrl: "https://danfy.test",
    ...sobre,
  };
  return { deps, signUp, resetPasswordForEmail };
}

const turnstileInvalido = async () => {
  throw new DanfyError("NAO_AUTENTICADO", { motivo: "TURNSTILE" });
};

describe("cadastrarUsuario", () => {
  const base = { email: "a@exemplo.com", senha: "umasenhalonga", token: "t", locale: "en" as const };

  it("Turnstile inválido não chama signUp", async () => {
    const m = montar({ turnstile: turnstileInvalido });
    expect(await cadastrarUsuario(base, m.deps)).toEqual({ ok: false, erro: "TURNSTILE" });
    expect(m.signUp).not.toHaveBeenCalled();
  });

  it("senha curta não chama Turnstile nem signUp", async () => {
    const turnstile = vi.fn(async () => {});
    const m = montar({ turnstile });
    expect(await cadastrarUsuario({ ...base, senha: "123456789" }, m.deps)).toEqual({ ok: false, erro: "SENHA_CURTA" });
    expect(turnstile).not.toHaveBeenCalled();
    expect(m.signUp).not.toHaveBeenCalled();
  });

  it("envia idioma em data e redirect de confirmação", async () => {
    const m = montar();
    expect(await cadastrarUsuario(base, m.deps)).toEqual({ ok: true });
    expect(m.signUp).toHaveBeenCalledWith({
      email: "a@exemplo.com",
      password: "umasenhalonga",
      options: {
        data: { idioma: "en" },
        emailRedirectTo: "https://danfy.test/auth/callback?next=%2Fen%2Fapp%3Fconta%3Dnova",
      },
    });
  });

  it("erro do Supabase vira GENERICO sem vazar detalhes", async () => {
    const m = montar({ signUp: async () => ({ error: { code: "unexpected_failure" } }) });
    expect(await cadastrarUsuario(base, m.deps)).toEqual({ ok: false, erro: "GENERICO" });
  });

  it("senha fraca segundo o Supabase vira SENHA_FRACA", async () => {
    const m = montar({ signUp: async () => ({ error: { code: "weak_password" } }) });
    expect(await cadastrarUsuario(base, m.deps)).toEqual({ ok: false, erro: "SENHA_FRACA" });
  });
});

describe("recuperarSenha", () => {
  it("Turnstile inválido não envia e-mail", async () => {
    const m = montar({ turnstile: turnstileInvalido });
    expect(await recuperarSenha({ email: "a@exemplo.com", token: "", locale: "pt" }, m.deps)).toEqual({
      ok: false,
      erro: "TURNSTILE",
    });
    expect(m.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("aponta o redirect para a nova senha traduzida e responde ok mesmo se o e-mail não existir", async () => {
    const m = montar({ resetPasswordForEmail: vi.fn(async () => ({ error: { code: "user_not_found" } })) });
    expect(await recuperarSenha({ email: "a@exemplo.com", token: "t", locale: "en" }, m.deps)).toEqual({ ok: true });
    expect(m.deps.resetPasswordForEmail).toHaveBeenCalledWith("a@exemplo.com", {
      redirectTo: "https://danfy.test/auth/callback?next=%2Fen%2Freset-password%2Fnew",
    });
  });
});
