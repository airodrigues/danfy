// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../messages/en.json";
import pt from "../../messages/pt.json";

let caminho = "/pt/app";
let params: Record<string, string> = { locale: "pt" };
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => caminho,
  useParams: () => params,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { AppShell } from "../../src/ui/app/AppShell";
import { PARAMETROS_UI5, folhaTemaUi5, temaUi5 } from "../../src/ui/app/tema";

function montar(locale: "pt" | "en" = "pt", isAdmin = false) {
  const sair = vi.fn(async () => {});
  render(
    <NextIntlClientProvider locale={locale} messages={locale === "pt" ? pt : en}>
      <AppShell email="ana@exemplo.com" sair={sair} temaInicial="light" isAdmin={isAdmin}>
        <p>conteúdo</p>
      </AppShell>
    </NextIntlClientProvider>,
  );
  return { sair };
}

describe("AppShell", () => {
  afterEach(() => {
    cleanup();
    params = { locale: "pt" };
  });

  it("renderiza os quatro itens de navegação com os rótulos das mensagens", async () => {
    caminho = "/pt/app";
    montar();
    const nav = await screen.findByRole("navigation", { name: pt.Shell.navegacao });
    for (const chave of ["historico", "chaves", "configuracoes", "docs"] as const) {
      const rotulo = pt.App.nav[chave];
      expect(nav.querySelector(`a[href]`) && screen.getAllByText(rotulo).length).toBeGreaterThan(0);
    }
    const links = Array.from(nav.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(links).toEqual(["/pt/app", "/pt/app/chaves", "/pt/app/configuracoes", "/pt/docs/api"]);
  });

  it("Docs abre em outra aba; os demais itens ficam na mesma", async () => {
    caminho = "/pt/app";
    montar();
    const nav = await screen.findByRole("navigation", { name: pt.Shell.navegacao });
    const porHref = Object.fromEntries(Array.from(nav.querySelectorAll("a")).map((a) => [a.getAttribute("href"), a]));
    expect(porHref["/pt/docs/api"]?.getAttribute("target")).toBe("_blank");
    expect(porHref["/pt/docs/api"]?.getAttribute("rel")).toContain("noopener");
    expect(porHref["/pt/app"]?.hasAttribute("target")).toBe(false);
  });

  it("só administradores veem o item Administração", async () => {
    caminho = "/pt/app";
    montar("pt", true);
    const nav = await screen.findByRole("navigation", { name: pt.Shell.navegacao });
    expect(Array.from(nav.querySelectorAll("a")).map((a) => a.getAttribute("href"))).toContain("/pt/admin");
    expect(screen.getAllByText(pt.App.nav.admin).length).toBeGreaterThan(0);
  });

  it("marca o item ativo com aria-current", async () => {
    caminho = "/pt/app/chaves";
    montar();
    const nav = await screen.findByRole("navigation", { name: pt.Shell.navegacao });
    const ativos = Array.from(nav.querySelectorAll("a[aria-current='page']"));
    expect(ativos.map((a) => a.textContent)).toEqual([pt.App.nav.chaves]);
  });

  it("histórico fica ativo em /app e em subrotas de geração", async () => {
    caminho = "/pt/app/geracoes/abc";
    params = { locale: "pt", id: "abc" };
    montar();
    const nav = await screen.findByRole("navigation", { name: pt.Shell.navegacao });
    expect(nav.querySelector("a[aria-current='page']")?.textContent).toBe(pt.App.nav.historico);
  });

  it("mostra o texto Danfy, o conteúdo e a troca de idioma", async () => {
    caminho = "/en/app";
    montar("en");
    await waitFor(() => expect(screen.getByText("conteúdo")).toBeTruthy());
    expect(document.body.textContent).toContain("Danfy");
    expect(screen.getByRole("link", { name: /Português/ })).toBeTruthy();
  });
});

describe("tema UI5", () => {
  it("deriva os parâmetros dos tokens Danfy e troca a fonte do tema", () => {
    expect(PARAMETROS_UI5["--sapBrandColor"]).toBe("var(--dfy-primary)");
    expect(PARAMETROS_UI5["--sapBackgroundColor"]).toBe("var(--dfy-bg)");
    expect(PARAMETROS_UI5["--sapTextColor"]).toBe("var(--dfy-text)");
    expect(PARAMETROS_UI5["--sapFontFamily"]).toBe("var(--dfy-font)");
    const css = folhaTemaUi5();
    expect(css).toContain(".dfy-app{");
    expect(css).not.toMatch(/"72"|72full/);
  });

  it("escolhe o tema base conforme data-theme", () => {
    expect(temaUi5("dark")).toBe("sap_horizon_dark");
    expect(temaUi5("light")).toBe("sap_horizon");
    expect(temaUi5(null)).toBe("sap_horizon");
  });
});
