import { expect, test } from "@playwright/test";
import { alertas, apagarUsuario, criarUsuarioDescartavel, entrar, MOTIVO, temAdminApi, type UsuarioTeste } from "./helpers";

test.describe("idioma e tema (sem backend)", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  const PARES: Array<[string, string]> = [
    ["/pt", "/en"],
    ["/pt/privacidade", "/en/privacy"],
    ["/pt/termos", "/en/terms"],
    ["/pt/entrar", "/en/sign-in"],
    ["/pt/docs/api", "/en/docs/api"],
  ];

  for (const [pt, en] of PARES) {
    test(`trocar idioma em ${pt} leva à página equivalente`, async ({ page }) => {
      await page.goto(pt);
      await page.locator("header").getByRole("link", { name: "English" }).click();
      await expect(page).toHaveURL(new RegExp(`${en.replace(/\//g, "\\/")}$`));
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await page.locator("header").getByRole("link", { name: /portugu/i }).click();
      await expect(page).toHaveURL(new RegExp(`${pt.replace(/\//g, "\\/")}$`));
    });
  }

  test("tema escuro persiste após recarregar", async ({ page }) => {
    await page.goto("/pt");
    const botao = page.locator("header").locator("[data-theme-mode]");
    // Ciclo: system -> light -> dark.
    for (let i = 0; i < 3 && (await botao.getAttribute("data-theme-mode")) !== "dark"; i++) {
      await botao.click();
    }
    await expect(botao).toHaveAttribute("data-theme-mode", "dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("header").locator("[data-theme-mode]")).toHaveAttribute("data-theme-mode", "dark");
    const cookies = await page.context().cookies();
    expect(cookies.find((c) => c.name === "danfy-theme")?.value).toBe("dark");
  });
});

test.describe("exclusão de conta (backend real)", () => {
  test.skip(!temAdminApi, MOTIVO.exclusao);
  let usuario: UsuarioTeste | undefined;

  test.beforeAll(async () => {
    usuario = await criarUsuarioDescartavel("e2e-excluir");
  });
  test.afterAll(async () => {
    await apagarUsuario(usuario);
  });

  test("excluir conta volta à home e o login falha", async ({ page }) => {
    const u = usuario!;
    await entrar(page, u);
    await page.goto("/pt/app/perfil");
    await page.getByRole("button", { name: /^excluir conta$/i }).click();
    await page.getByLabel(/e-?mail de confirma/i).fill(u.email);
    await page.getByRole("button", { name: /excluir definitivamente/i }).click();
    await page.waitForURL(/\/pt\/?$/, { timeout: 30_000 });

    await page.goto("/pt/entrar");
    await page.getByLabel(/^e-?mail/i).fill(u.email);
    await page.getByLabel(/^senha/i).fill(u.senha);
    await page.getByRole("button", { name: /^entrar$/i }).click();
    await expect(alertas(page)).toBeVisible();
    await expect(page).toHaveURL(/\/pt\/entrar/);
  });
});
