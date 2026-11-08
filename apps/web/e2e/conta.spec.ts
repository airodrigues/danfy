import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import {
  alertas,
  apagarUsuario,
  entrar,
  lerXmlValido,
  MOTIVO,
  obterUsuarioTeste,
  temUsuario,
  temXmlValido,
  XML_DPS,
  type UsuarioTeste,
} from "./helpers";

test.describe("conta (backend real)", () => {
  test.skip(!temUsuario, MOTIVO.conta);
  test.use({ viewport: { width: 1280, height: 900 } });

  let usuario: UsuarioTeste | undefined;

  test.beforeAll(async () => {
    usuario = await obterUsuarioTeste();
  });
  test.afterAll(async () => {
    await apagarUsuario(usuario);
  });
  test.beforeEach(async ({ page }) => {
    await entrar(page, usuario!);
    await page.goto("/pt/app");
  });

  test("histórico abre vazio ou com linhas e mostra o uso do mês", async ({ page }) => {
    await expect(page.getByRole("heading", { name: /hist.rico/i }).first()).toBeVisible();
    await expect(page.getByRole("progressbar", { name: /gera..es mensais/i })).toBeVisible();
  });

  test("gera pela área de envio: linha no topo, painel aberto e download", async ({ page }) => {
    test.skip(!temXmlValido, MOTIVO.xml);
    await page.locator('input[type="file"]').first().setInputFiles({
      name: "nota-valida.xml",
      mimeType: "text/xml",
      buffer: await lerXmlValido(),
    });
    await page.getByRole("button", { name: /^gerar danfse$/i }).click();
    const painel = page.getByRole("complementary", { name: /detalhe da gera/i });
    await expect(painel).toBeVisible({ timeout: 45_000 });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      painel.getByRole("button", { name: /baixar pdf/i }).or(painel.getByRole("link", { name: /baixar pdf/i })).click(),
    ]);
    const inicio = (await readFile(await download.path())).subarray(0, 5).toString("latin1");
    expect(inicio).toBe("%PDF-");
  });

  test("filtro por status erro lista a falha e filtro de sucesso a oculta", async ({ page }) => {
    // Gera uma falha tipada (DPS) pela área de envio; o servidor grava a linha de erro no histórico.
    await page.locator('input[type="file"]').first().setInputFiles({
      name: "dps.xml",
      mimeType: "text/xml",
      buffer: XML_DPS,
    });
    await page.getByRole("button", { name: /^gerar danfse$/i }).click();
    await expect(alertas(page).first()).toContainText("TIPO_NAO_SUPORTADO", { timeout: 30_000 });

    await page.goto("/pt/app?status=erro");
    await expect(page.getByText("TIPO_NAO_SUPORTADO").first()).toBeVisible();
    await page.goto("/pt/app?status=sucesso");
    await expect(page.getByText("TIPO_NAO_SUPORTADO")).toHaveCount(0);
  });

  test('"Preciso de mais" envia o pedido', async ({ page }) => {
    await page.getByRole("button", { name: /preciso de mais/i }).click();
    await page.getByLabel(/volume mensal estimado/i).fill("500");
    await page.getByRole("button", { name: /enviar pedido/i }).click();
    await expect(page.getByText(/pedido enviado/i).first()).toBeVisible({ timeout: 15_000 });
  });
});
