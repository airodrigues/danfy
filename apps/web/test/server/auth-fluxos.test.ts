import { describe, expect, it, vi } from "vitest";
import { cadastrarUsuario, definirNovaSenha, recuperarSenha, type AuthFluxoDeps } from "../../src/server/auth/fluxos";

function montar(sobre: Partial<AuthFluxoDeps> = {}) {
  const signUp = vi.fn<AuthFluxoDeps["signUp"]>(async () => ({ error: null }));
  const resetPasswordForEmail = vi.fn<AuthFluxoDeps["resetPasswordForEmail"]>(async () => ({ error: null }));
  const updateUser = vi.fn<AuthFluxoDeps["updateUser"]>(async () => ({ error: null }));
  const deps: AuthFluxoDeps = { signUp, resetPasswordForEmail, updateUser, siteUrl: "https://danfy.test", senhaMin: 10, ...sobre };
  return { deps, signUp, resetPasswordForEmail, updateUser };
}

describe("cadastrarUsuario", () => {
  const base = { email: "a@exemplo.com", senha: "umasenhalonga", token: "t", locale: "en" as const };

  it("respeita deps.senhaMin (6 aceita senha de 6; 5 não)", async () => {
    const m = montar({ senhaMin: 6 });
    expect(await cadastrarUsuario({ ...base, senha: "12345" }, m.deps)).toEqual({ ok: false, erro: "SENHA_CURTA" });
    expect(await cadastrarUsuario({ ...base, senha: "123456" }, m.deps)).toEqual({ ok: true });
    expect(m.signUp).toHaveBeenCalledTimes(1);
  });

  it("sem token do Turnstile não chama signUp", async () => {
    const m = montar();
    expect(await cadastrarUsuario({ ...base, token: "" }, m.deps)).toEqual({ ok: false, erro: "TURNSTILE" });
    expect(m.signUp).not.toHaveBeenCalled();
  });

  it("senha curta não chama signUp", async () => {
    const m = montar();
    expect(await cadastrarUsuario({ ...base, senha: "123456789" }, m.deps)).toEqual({ ok: false, erro: "SENHA_CURTA" });
    expect(m.signUp).not.toHaveBeenCalled();
  });

  it("sem confirmação de e-mail no projeto (o Supabase já devolve a sessão), indica que a conta entrou", async () => {
    const m = montar();
    m.signUp.mockResolvedValueOnce({ data: { session: { access_token: "x" } }, error: null });
    expect(await cadastrarUsuario(base, m.deps)).toEqual({ ok: true, logado: true });
  });

  it("envia idioma, redirect de confirmação e o token como captchaToken (validado pelo Supabase)", async () => {
    const m = montar();
    expect(await cadastrarUsuario(base, m.deps)).toEqual({ ok: true });
    expect(m.signUp).toHaveBeenCalledWith({
      email: "a@exemplo.com",
      password: "umasenhalonga",
      options: {
        data: { idioma: "en" },
        emailRedirectTo: "https://danfy.test/auth/callback?next=%2Fen%2Fapp%3Fconta%3Dnova",
        captchaToken: "t",
      },
    });
  });

  it("captcha recusado pelo Supabase vira TURNSTILE", async () => {
    const m = montar({ signUp: async () => ({ error: { code: "captcha_failed" } }) });
    expect(await cadastrarUsuario(base, m.deps)).toEqual({ ok: false, erro: "TURNSTILE" });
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
  it("sem token não envia e-mail", async () => {
    const m = montar();
    expect(await recuperarSenha({ email: "a@exemplo.com", token: "", locale: "pt" }, m.deps)).toEqual({
      ok: false,
      erro: "TURNSTILE",
    });
    expect(m.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("aponta o redirect para a nova senha traduzida, passa captchaToken e responde ok se o e-mail não existir", async () => {
    const m = montar({ resetPasswordForEmail: vi.fn(async () => ({ error: { code: "user_not_found" } })) });
    expect(await recuperarSenha({ email: "a@exemplo.com", token: "t", locale: "en" }, m.deps)).toEqual({ ok: true });
    expect(m.deps.resetPasswordForEmail).toHaveBeenCalledWith("a@exemplo.com", {
      redirectTo: "https://danfy.test/auth/callback?next=%2Fen%2Freset-password%2Fnew",
      captchaToken: "t",
    });
  });
});

describe("definirNovaSenha", () => {
  it("senha de 9 caracteres é recusada no servidor sem chamar o Supabase", async () => {
    const m = montar();
    expect(await definirNovaSenha({ senha: "123456789" }, m.deps)).toEqual({ ok: false, erro: "SENHA_CURTA" });
    expect(m.updateUser).not.toHaveBeenCalled();
  });

  it("senha válida atualiza o usuário da sessão de recuperação", async () => {
    const m = montar();
    expect(await definirNovaSenha({ senha: "umasenhalonga" }, m.deps)).toEqual({ ok: true });
    expect(m.updateUser).toHaveBeenCalledWith({ password: "umasenhalonga" });
  });

  it("sem sessão de recuperação vira SEM_SESSAO", async () => {
    const m = montar({ updateUser: async () => ({ error: { code: "session_not_found" } }) });
    expect(await definirNovaSenha({ senha: "umasenhalonga" }, m.deps)).toEqual({ ok: false, erro: "SEM_SESSAO" });
  });
});

describe("definirNovaSenha com senhaMin configurável", () => {
  it("respeita deps.senhaMin", async () => {
    const m = montar({ senhaMin: 6 });
    expect(await definirNovaSenha({ senha: "12345" }, m.deps)).toEqual({ ok: false, erro: "SENHA_CURTA" });
    expect(await definirNovaSenha({ senha: "123456" }, m.deps)).toEqual({ ok: true });
    const dez = montar({ senhaMin: 10 });
    expect(await definirNovaSenha({ senha: "123456789" }, dez.deps)).toEqual({ ok: false, erro: "SENHA_CURTA" });
  });
});
