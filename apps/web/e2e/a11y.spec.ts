import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  apagarUsuario,
  entrar,
  fixarTema,
  lerXmlValido,
  MOTIVO,
  obterUsuarioTeste,
  PAGINAS_PUBLICAS,
  resolverMfaAdmin,
  TEMAS,
  temAdmin,
  temUsuario,
  temXmlValido,
  usuarioAdmin,
  type UsuarioTeste,
} from "./helpers";

async function auditar(page: Page, excluir: string[] = []): Promise<void> {
  let axe = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
  for (const seletor of excluir) axe = axe.exclude(seletor);
  const r = await axe.analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  // Só ids e alvos: o relatório não precisa (nem deve) carregar o conteúdo da página.
  const resumo = graves.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
  expect(resumo, `violações axe graves:\n${resumo.join("\n")}`).toEqual([]);
}

test.describe("acessibilidade: páginas públicas", () => {
  for (const tema of TEMAS) {
    for (const p of PAGINAS_PUBLICAS) {
      test(`${p.nome} ${tema}`, async ({ page }) => {
        test.skip(p.temaAplicado === false && tema === "dark", "página fora do layout com tema");
        await fixarTema(page, tema);
        await page.goto(p.caminho);
        if (p.temaAplicado !== false) await expect(page.locator("html")).toHaveAttribute("data-theme", tema);
        await page.evaluate(() => document.fonts.ready);
        // A referência interativa é o Scalar (terceiros, com a paleta própria dele): o restante da página é auditado.
        await auditar(page, p.nome === "docs-api" ? [".references-rendered", ".scalar-app", ".scalar"] : []);
      });
    }
  }
});

test.describe("acessibilidade: telas logadas (backend real)", () => {
  test.skip(!temUsuario, MOTIVO.conta);
  let usuario: UsuarioTeste | undefined;

  test.beforeAll(async () => {
    usuario = await obterUsuarioTeste();
  });
  test.afterAll(async () => {
    await apagarUsuario(usuario);
  });

  for (const tema of TEMAS) {
    test(`histórico ${tema}`, async ({ page }) => {
      await fixarTema(page, tema);
      await entrar(page, usuario!);
      await page.goto("/pt/app");
      await expect(page.getByRole("progressbar")).toBeVisible();
      await auditar(page);
    });

    test(`histórico com painel ${tema}`, async ({ page }) => {
      test.skip(!temXmlValido, MOTIVO.xml);
      await fixarTema(page, tema);
      await entrar(page, usuario!);
      await page.goto("/pt/app");
      await page.locator('input[type="file"]').first().setInputFiles({
        name: "nota.xml",
        mimeType: "text/xml",
        buffer: await lerXmlValido(),
      });
      await page.getByRole("button", { name: /^gerar danfse$/i }).click();
      await expect(page.getByRole("complementary", { name: /detalhe da gera/i })).toBeVisible({ timeout: 45_000 });
      await auditar(page);
    });

    test(`chaves ${tema}`, async ({ page }) => {
      await fixarTema(page, tema);
      await entrar(page, usuario!);
      await page.goto("/pt/app/chaves");
      await expect(page.getByRole("heading", { name: /chaves de api/i }).first()).toBeVisible();
      await auditar(page);
    });
  }
});

test.describe("acessibilidade: administração (backend real)", () => {
  test.skip(!temAdmin, MOTIVO.admin);

  for (const tema of TEMAS) {
    test(`admin ${tema}`, async ({ page }) => {
      await fixarTema(page, tema);
      await entrar(page, usuarioAdmin());
      await resolverMfaAdmin(page);
      await page.goto("/pt/admin");
      await auditar(page);
    });
  }
});
