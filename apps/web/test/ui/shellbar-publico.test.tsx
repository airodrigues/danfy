// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import pt from "../../messages/pt.json";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/pt/docs/api",
  useParams: () => ({ locale: "pt" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { ShellBar } from "../../src/ui/public/ShellBar";

function montar(logado: boolean) {
  render(
    <NextIntlClientProvider locale="pt" messages={pt}>
      <ShellBar logado={logado} />
    </NextIntlClientProvider>,
  );
}

describe("ShellBar público", () => {
  afterEach(cleanup);

  it("sem sessão mostra Entrar e Criar conta", () => {
    montar(false);
    expect(screen.getByRole("link", { name: pt.Shell.entrar })).toHaveAttribute("href", "/pt/entrar");
    expect(screen.getByRole("link", { name: pt.Shell.criarConta })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: pt.Shell.minhaConta })).toBeNull();
  });

  it("com sessão mostra só 'Minha conta', levando à área logada", () => {
    montar(true);
    expect(screen.getByRole("link", { name: pt.Shell.minhaConta })).toHaveAttribute("href", "/pt/app");
    expect(screen.queryByRole("link", { name: pt.Shell.entrar })).toBeNull();
    expect(screen.queryByRole("link", { name: pt.Shell.criarConta })).toBeNull();
  });
});
