// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../messages/en.json";
import pt from "../../messages/pt.json";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/pt/entrar",
  useParams: () => ({ locale: "pt" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

const widget = vi.hoisted(() => ({ token: "tok-turnstile" }));
vi.mock("../../src/ui/public/Turnstile", () => ({
  Turnstile: ({ ref }: { ref?: { current: unknown } }) => {
    if (ref) ref.current = { obterToken: async () => widget.token };
    return null;
  },
}));

const cliente = vi.hoisted(() => ({
  auth: {
    signInWithPassword: vi.fn(),
    signInWithOAuth: vi.fn<(a: unknown) => Promise<{ error: null }>>(async () => ({ error: null })),
    resend: vi.fn<(a: unknown) => Promise<{ error: null }>>(async () => ({ error: null })),
    updateUser: vi.fn(),
  },
}));
vi.mock("../../src/server/supabase/browser", () => ({ criarSupabaseNavegador: () => cliente }));
vi.mock("../../src/ui/analytics", () => ({ rastrear: vi.fn() }));

import { AuthForm } from "../../src/ui/public/AuthForm";

const config = { url: "https://x.supabase.co", anonKey: "anon" };

function montar(
  modo: "entrar" | "cadastro" | "recuperar" | "nova",
  extra: Partial<Parameters<typeof AuthForm>[0]> = {},
  locale: "pt" | "en" = "pt",
) {
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === "pt" ? pt : en}>
      <AuthForm modo={modo} locale={locale} siteKey="" supabase={config} {...extra} />
    </NextIntlClientProvider>,
  );
}

async function preencher(email: string, senha: string) {
  const u = userEvent.setup();
  await u.type(screen.getByLabelText(/^E-mail/), email);
  await u.type(screen.getByLabelText(/^Senha/), senha);
  return u;
}

describe("AuthForm", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("cadastro com senhaMin=6: mostra a dica dinâmica e só bloqueia abaixo de 6", async () => {
    const cadastrar = vi.fn(async () => ({ ok: true as const }));
    montar("cadastro", { senhaMin: 6, acoes: { cadastrar, recuperar: vi.fn(), novaSenha: vi.fn() } });
    expect(screen.getByText("Mínimo de 6 caracteres.")).toBeTruthy();
    const u = await preencher("a@exemplo.com", "12345");
    await u.click(screen.getByRole("button", { name: "Criar conta" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/pelo menos 6 caracteres/);
    expect(cadastrar).not.toHaveBeenCalled();
  });

  it("cadastro: senha de 9 caracteres mostra erro e não chama o servidor", async () => {
    const cadastrar = vi.fn(async () => ({ ok: true as const }));
    montar("cadastro", { acoes: { cadastrar, recuperar: vi.fn(), novaSenha: vi.fn() } });
    const u = await preencher("a@exemplo.com", "123456789");
    await u.click(screen.getByRole("button", { name: "Criar conta" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/10 caracteres/);
    expect(cadastrar).not.toHaveBeenCalled();
  });

  it("cadastro com sucesso mostra 'confira seu e-mail'", async () => {
    const cadastrar = vi.fn(async () => ({ ok: true as const }));
    montar("cadastro", { acoes: { cadastrar, recuperar: vi.fn(), novaSenha: vi.fn() } });
    const u = await preencher("a@exemplo.com", "umasenhalonga");
    await u.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(await screen.findByText(/Confira seu e-mail/)).toBeTruthy();
    expect(cadastrar).toHaveBeenCalledWith({ email: "a@exemplo.com", senha: "umasenhalonga", token: "", locale: "pt" });
  });

  it("cadastro que já entra (projeto sem confirmação de e-mail) vai direto para a área logada", async () => {
    const assign = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { ...original, assign } });
    try {
      const cadastrar = vi.fn(async () => ({ ok: true as const, logado: true as const }));
      montar("cadastro", { acoes: { cadastrar, recuperar: vi.fn(), novaSenha: vi.fn() } });
      const u = await preencher("a@exemplo.com", "umasenhalonga");
      await u.click(screen.getByRole("button", { name: "Criar conta" }));
      await waitFor(() => expect(assign).toHaveBeenCalledWith("/pt/app?conta=nova"));
      expect(screen.queryByText(/Confira seu e-mail/)).toBeNull();
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: original });
    }
  });

  it("cadastro com widget: o token do Turnstile segue para a ação", async () => {
    const cadastrar = vi.fn(async () => ({ ok: true as const }));
    montar("cadastro", { siteKey: "site-key", acoes: { cadastrar, recuperar: vi.fn(), novaSenha: vi.fn() } });
    const u = await preencher("a@exemplo.com", "umasenhalonga");
    await u.click(screen.getByRole("button", { name: "Criar conta" }));
    await screen.findByText(/Confira seu e-mail/);
    expect(cadastrar).toHaveBeenCalledWith({
      email: "a@exemplo.com",
      senha: "umasenhalonga",
      token: "tok-turnstile",
      locale: "pt",
    });
  });

  it("nova senha: senha de 9 caracteres não chama a ação; 10 chama", async () => {
    const novaSenha = vi.fn(async () => ({ ok: false as const, erro: "SEM_SESSAO" as const }));
    montar("nova", { acoes: { cadastrar: vi.fn(), recuperar: vi.fn(), novaSenha } });
    const u = userEvent.setup();
    await u.type(screen.getByLabelText(/^Nova senha/), "123456789");
    await u.click(screen.getByRole("button", { name: "Salvar nova senha" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/10 caracteres/);
    expect(novaSenha).not.toHaveBeenCalled();
    await u.type(screen.getByLabelText(/^Nova senha/), "0");
    await u.click(screen.getByRole("button", { name: "Salvar nova senha" }));
    await waitFor(() => expect(novaSenha).toHaveBeenCalledWith({ senha: "1234567890" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/expirou/);
  });

  it("cadastro: erro de Turnstile do servidor é mostrado localizado", async () => {
    const cadastrar = vi.fn(async () => ({ ok: false as const, erro: "TURNSTILE" as const }));
    montar("cadastro", { acoes: { cadastrar, recuperar: vi.fn(), novaSenha: vi.fn() } }, "en");
    const u = userEvent.setup();
    await u.type(screen.getByLabelText(/^Email/), "a@exemplo.com");
    await u.type(screen.getByLabelText(/^Password/), "umasenhalonga");
    await u.click(screen.getByRole("button", { name: "Create account" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/verification/i);
  });

  it("login com erro mostra a mensagem genérica", async () => {
    cliente.auth.signInWithPassword.mockResolvedValue({
      error: { code: "invalid_credentials", message: "Invalid login credentials" },
    });
    montar("entrar");
    const u = await preencher("a@exemplo.com", "qualquercoisa");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    expect((await screen.findByRole("alert")).textContent).toBe("E-mail ou senha inválidos.");
    expect(screen.queryByRole("button", { name: /Reenviar/ })).toBeNull();
  });

  it("login envia o token do Turnstile como captchaToken", async () => {
    cliente.auth.signInWithPassword.mockResolvedValue({ error: null });
    montar("entrar", { siteKey: "site-key" });
    const u = await preencher("a@exemplo.com", "umasenhalonga");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    await waitFor(() =>
      expect(cliente.auth.signInWithPassword).toHaveBeenCalledWith({
        email: "a@exemplo.com",
        password: "umasenhalonga",
        options: { captchaToken: "tok-turnstile" },
      }),
    );
  });

  it("login de usuário não confirmado oferece reenviar confirmação", async () => {
    cliente.auth.signInWithPassword.mockResolvedValue({
      error: { code: "email_not_confirmed", message: "Email not confirmed" },
    });
    montar("entrar", { siteKey: "site-key" });
    const u = await preencher("a@exemplo.com", "umasenhalonga");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    await u.click(await screen.findByRole("button", { name: /Reenviar confirmação/ }));
    await waitFor(() =>
      expect(cliente.auth.resend).toHaveBeenCalledWith({
        type: "signup",
        email: "a@exemplo.com",
        options: {
          captchaToken: "tok-turnstile",
          emailRedirectTo: `${window.location.origin}/auth/callback?next=%2Fpt%2Fapp`,
        },
      }),
    );
  });

  it("botões Google e Microsoft usam provider google e azure", async () => {
    montar("entrar");
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Google/ }));
    expect(cliente.auth.signInWithOAuth).toHaveBeenLastCalledWith({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=%2Fpt%2Fapp` },
    });
    await u.click(screen.getByRole("button", { name: /Microsoft/ }));
    const ultima = cliente.auth.signInWithOAuth.mock.lastCall![0] as {
      provider: string;
      options: { scopes?: string; redirectTo: string };
    };
    expect(ultima.provider).toBe("azure");
    expect(ultima.options.scopes).toBe("email");
    expect(ultima.options.redirectTo).toContain("/auth/callback?next=");
  });

  it("sem configuração do Supabase o formulário aparece e o envio falha com mensagem localizada", async () => {
    montar("entrar", { supabase: null });
    const u = await preencher("a@exemplo.com", "umasenhalonga");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/indisponível/);
  });
});
