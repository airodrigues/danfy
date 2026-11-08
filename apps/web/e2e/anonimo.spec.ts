import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { alertas, lerXmlValido, MOTIVO, temXmlValido, E2E, XML_DPS, XML_MALFORMADO } from "./helpers";

const PUBLICAS: Array<{ nome: string; caminho: string }> = [
  { nome: "home pt", caminho: "/pt" },
  { nome: "home en", caminho: "/en" },
  { nome: "docs/api", caminho: "/pt/docs/api" },
  { nome: "privacidade", caminho: "/pt/privacidade" },
  { nome: "privacy", caminho: "/en/privacy" },
  { nome: "termos", caminho: "/pt/termos" },
  { nome: "terms", caminho: "/en/terms" },
  { nome: "entrar", caminho: "/pt/entrar" },
  { nome: "sign-in", caminho: "/en/sign-in" },
];

async function enviarXml(page: Page, nome: string, conteudo: Buffer): Promise<void> {
  // O primeiro input de arquivo é o da nota; o segundo, o do evento opcional.
  await page.locator('input[type="file"]').first().setInputFiles({ name: nome, mimeType: "text/xml", buffer: conteudo });
  await expect(page.locator("strong").filter({ hasText: nome })).toBeVisible();
  await page.getByRole("button", { name: /^(gerar danfse|generate danfse)$/i }).click();
}

test.describe("páginas públicas (sem backend)", () => {
  for (const p of PUBLICAS) {
    test(`${p.nome} carrega`, async ({ page }) => {
      const resposta = await page.goto(p.caminho);
      expect(resposta?.status()).toBe(200);
      await expect(page.locator("main").first()).toBeVisible();
      await expect(page.locator("h1").first()).toBeVisible();
      await expect(page).toHaveTitle(/Danfy/);
    });
  }

  test("home: estado inicial do conversor (lado a lado em desktop)", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/pt");
    await expect(page.getByRole("form", { name: /conversor/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /gerar danfse/i })).toBeDisabled();
    const hero = await page.locator("h1").first().boundingBox();
    const form = await page.getByRole("form", { name: /conversor/i }).boundingBox();
    expect(hero && form).toBeTruthy();
    // Título e conversor ocupam colunas diferentes (o formulário começa à direita do título).
    expect(form!.x).toBeGreaterThan(hero!.x + 100);
  });

  test("página inexistente responde 404 com a tela própria", async ({ page }) => {
    const resposta = await page.goto("/pt/nao-existe-mesmo");
    expect(resposta?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: /não encontrada|not found/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /voltar|back to home/i }).first()).toBeVisible();
  });

  test("/pt/app sem sessão redireciona para a entrada com next", async ({ page }) => {
    await page.goto("/pt/app");
    await expect(page).toHaveURL(/\/pt\/entrar\?next=/);
  });

  test("/en/app sem sessão redireciona para a entrada em inglês", async ({ page }) => {
    await page.goto("/en/app");
    await expect(page).toHaveURL(/\/en\/sign-in\?next=/);
  });

  test("conversor mostra o cartão de erro tipado quando o servidor recusa o envio", async ({ page }) => {
    // Sem chave do Turnstile o envio segue sem token: o servidor recusa (401 NAO_AUTENTICADO/TURNSTILE);
    // sem backend configurado ele responde 500 ERRO_INTERNO. Nos dois casos a tela mostra o erro, sem quebrar.
    await page.goto("/pt");
    await enviarXml(page, "nota.xml", XML_DPS);
    const alerta = alertas(page);
    await expect(alerta).toBeVisible({ timeout: 30_000 });
    await expect(alerta).toContainText(/NAO_AUTENTICADO|ERRO_INTERNO|TIPO_NAO_SUPORTADO/);
    await expect(page.getByRole("button", { name: /gerar danfse/i })).toBeVisible();
  });

  test("dropzone recusa arquivo que não é XML", async ({ page }) => {
    await page.goto("/pt");
    await page.locator('input[type="file"]').first().setInputFiles({
      name: "nota.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("oi"),
    });
    await expect(page.getByText(/xml/i).filter({ hasText: /apenas|somente|só|arquivo/i }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /gerar danfse/i })).toBeDisabled();
  });
});

test.describe("envio anônimo (backend real)", () => {
  test.skip(!E2E.turnstileBypass, MOTIVO.turnstile);

  test("DPS mostra a dica de DPS", async ({ page }) => {
    await page.goto("/pt");
    await enviarXml(page, "dps.xml", XML_DPS);
    const alerta = alertas(page);
    await expect(alerta).toContainText("TIPO_NAO_SUPORTADO", { timeout: 30_000 });
    await expect(alerta).toContainText(/DPS/);
  });

  test("XML malformado mostra o erro tipado", async ({ page }) => {
    await page.goto("/pt");
    await enviarXml(page, "quebrado.xml", XML_MALFORMADO);
    await expect(alertas(page)).toContainText("XML_MALFORMADO", { timeout: 30_000 });
  });

  test("arquivo .XML maiúsculo é aceito e o primeiro de vários é usado", async ({ page }) => {
    await page.goto("/pt");
    await page.locator('input[type="file"]').first().setInputFiles([
      { name: "NOTA.XML", mimeType: "application/xml", buffer: XML_DPS },
      { name: "outro.xml", mimeType: "text/xml", buffer: XML_MALFORMADO },
    ]);
    await expect(page.locator("strong").filter({ hasText: "NOTA.XML" })).toBeVisible();
    await expect(page.locator("strong").filter({ hasText: "outro.xml" })).toHaveCount(0);
  });

  test("XML válido: visualização e download de um PDF", async ({ page }) => {
    test.skip(!temXmlValido, MOTIVO.xml);
    await page.goto("/pt");
    await enviarXml(page, "nota-valida.xml", await lerXmlValido());
    await expect(page.getByRole("button", { name: /gerar outro/i })).toBeVisible({ timeout: 45_000 });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: /baixar pdf/i }).click(),
    ]);
    const caminho = await download.path();
    const inicio = (await readFile(caminho)).subarray(0, 5).toString("latin1");
    expect(inicio).toBe("%PDF-");
  });
});
