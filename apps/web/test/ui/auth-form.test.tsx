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

  it("cadastro: senha de 9 caracteres mostra erro e não chama o servidor", async () => {
    const cadastrar = vi.fn(async () => ({ ok: true as const }));
    montar("cadastro", { acoes: { cadastrar, recuperar: vi.fn() } });
    const u = await preencher("a@exemplo.com", "123456789");
    await u.click(screen.getByRole("button", { name: "Criar conta" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/10 caracteres/);
    expect(cadastrar).not.toHaveBeenCalled();
  });

  it("cadastro com sucesso mostra 'confira seu e-mail'", async () => {
    const cadastrar = vi.fn(async () => ({ ok: true as const }));
    montar("cadastro", { acoes: { cadastrar, recuperar: vi.fn() } });
    const u = await preencher("a@exemplo.com", "umasenhalonga");
    await u.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(await screen.findByText(/Confira seu e-mail/)).toBeTruthy();
    expect(cadastrar).toHaveBeenCalledWith({ email: "a@exemplo.com", senha: "umasenhalonga", token: "", locale: "pt" });
  });

  it("cadastro: erro de Turnstile do servidor é mostrado localizado", async () => {
    const cadastrar = vi.fn(async () => ({ ok: false as const, erro: "TURNSTILE" as const }));
    montar("cadastro", { acoes: { cadastrar, recuperar: vi.fn() } }, "en");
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

  it("login de usuário não confirmado oferece reenviar confirmação", async () => {
    cliente.auth.signInWithPassword.mockResolvedValue({
      error: { code: "email_not_confirmed", message: "Email not confirmed" },
    });
    montar("entrar");
    const u = await preencher("a@exemplo.com", "umasenhalonga");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    await u.click(await screen.findByRole("button", { name: /Reenviar confirmação/ }));
    await waitFor(() => expect(cliente.auth.resend).toHaveBeenCalledWith({ type: "signup", email: "a@exemplo.com" }));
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
    const ultima = cliente.auth.signInWithOAuth.mock.lastCall![0] as { provider: string };
    expect(ultima.provider).toBe("azure");
  });

  it("sem configuração do Supabase o formulário aparece e o envio falha com mensagem localizada", async () => {
    montar("entrar", { supabase: null });
    const u = await preencher("a@exemplo.com", "umasenhalonga");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/indisponível/);
  });
});
