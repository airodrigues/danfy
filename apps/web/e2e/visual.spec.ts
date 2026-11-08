import { expect, test, type Page } from "@playwright/test";
import {
  apagarUsuario,
  entrar,
  fixarTema,
  lerXmlValido,
  LARGURAS,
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

// Goldens em e2e/__screenshots__/<plataforma>/visual.spec.ts/. Os de Linux são gerados no CI (README, seção E2E).

async function estabilizar(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "*,*::before,*::after{caret-color:transparent!important}" });
}

test.describe("regressão visual: páginas públicas", () => {
  for (const tema of TEMAS) {
    for (const tela of LARGURAS) {
      for (const p of PAGINAS_PUBLICAS) {
        test(`${p.nome} ${tema} ${tela.nome}`, async ({ page }) => {
          test.skip(p.temaAplicado === false && tema === "dark", "página fora do layout com tema");
          await page.setViewportSize({ width: tela.width, height: tela.height });
          await fixarTema(page, tema);
          await page.goto(p.caminho);
          if (p.temaAplicado !== false) await expect(page.locator("html")).toHaveAttribute("data-theme", tema);
          await estabilizar(page);
          if (tela.width < 600) {
            // Sem rolagem horizontal no celular.
            const largura = await page.evaluate(() => document.documentElement.scrollWidth);
            expect(largura).toBeLessThanOrEqual(tela.width);
          }
          await expect(page).toHaveScreenshot(`${p.nome}-${tema}-${tela.nome}.png`, { fullPage: true });
        });
      }
    }
  }
});

test.describe("regressão visual: telas logadas (backend real)", () => {
  test.skip(!temUsuario, MOTIVO.conta);
  let usuario: UsuarioTeste | undefined;

  test.beforeAll(async () => {
    usuario = await obterUsuarioTeste();
  });
  test.afterAll(async () => {
    await apagarUsuario(usuario);
  });

  for (const tema of TEMAS) {
    for (const tela of LARGURAS) {
      test(`home depois de gerar ${tema} ${tela.nome}`, async ({ browser }) => {
        test.skip(!temXmlValido, MOTIVO.xml);
        const page = await (await browser.newContext({ viewport: tela })).newPage();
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
        await estabilizar(page);
        await expect(page).toHaveScreenshot(`historico-painel-${tema}-${tela.nome}.png`, {
          // Datas, números e identificadores variam a cada geração.
          mask: [page.locator("table"), page.locator("ul[aria-label]"), page.getByRole("complementary")],
        });
        await page.context().close();
      });

      test(`chaves ${tema} ${tela.nome}`, async ({ browser }) => {
        const page = await (await browser.newContext({ viewport: tela })).newPage();
        await fixarTema(page, tema);
        await entrar(page, usuario!);
        await page.goto("/pt/app/chaves");
        await expect(page.getByRole("heading", { name: /chaves de api/i }).first()).toBeVisible();
        await estabilizar(page);
        await expect(page).toHaveScreenshot(`chaves-${tema}-${tela.nome}.png`);
        await page.context().close();
      });
    }
  }
});

test.describe("regressão visual: administração (backend real)", () => {
  test.skip(!temAdmin, MOTIVO.admin);

  for (const tema of TEMAS) {
    for (const tela of LARGURAS) {
      test(`admin ${tema} ${tela.nome}`, async ({ browser }) => {
        const page = await (await browser.newContext({ viewport: tela })).newPage();
        await fixarTema(page, tema);
        await entrar(page, usuarioAdmin());
        await resolverMfaAdmin(page);
        await page.goto("/pt/admin");
        await estabilizar(page);
        // Números da plataforma mudam: só o layout é comparado.
        await expect(page).toHaveScreenshot(`admin-${tema}-${tela.nome}.png`, { mask: [page.locator("main")] });
        await page.context().close();
      });
    }
  }
});
