import { expect, test } from "@playwright/test";
import {
  apagarUsuario,
  entrar,
  lerXmlValido,
  MOTIVO,
  obterUsuarioTeste,
  temUsuario,
  temXmlValido,
  type UsuarioTeste,
} from "./helpers";

test.describe("API e chaves (backend real)", () => {
  test.skip(!temUsuario, MOTIVO.conta);
  test.use({ viewport: { width: 1280, height: 900 } });

  let usuario: UsuarioTeste | undefined;

  test.beforeAll(async () => {
    usuario = await obterUsuarioTeste();
  });
  test.afterAll(async () => {
    await apagarUsuario(usuario);
  });

  test("cria, copia, usa e revoga uma chave", async ({ page, request }) => {
    test.skip(!temXmlValido, MOTIVO.xml);
    await entrar(page, usuario!);
    await page.goto("/pt/app/chaves");
    await page.getByLabel(/nome da chave/i).fill("e2e");
    await page.getByRole("button", { name: /^criar chave$/i }).click();

    const clara = page.getByTestId("chave-clara");
    await expect(clara).toBeVisible();
    const chave = ((await clara.textContent()) ?? "").trim();
    expect(chave).toMatch(/^dfy_live_[0-9A-Za-z]+$/);
    await page.getByRole("button", { name: /copiar chave/i }).click();
    await expect(page.getByText(/chave copiada/i)).toBeVisible();
    await page.getByRole("button", { name: /^fechar$/i }).click();

    const xml = await lerXmlValido();
    const chamar = () =>
      request.post("/api/v1/danfse", {
        headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/xml" },
        data: xml,
      });
    const ok = await chamar();
    expect(ok.status()).toBe(200);
    expect(ok.headers()["content-type"]).toContain("application/pdf");
    expect((await ok.body()).subarray(0, 5).toString("latin1")).toBe("%PDF-");

    await page.getByRole("button", { name: /^revogar$/i }).first().click();
    await page.getByRole("button", { name: /^revogar$/i }).last().click();
    await expect(page.getByText(/^revogada$/i)).toBeVisible();

    const revogada = await chamar();
    expect(revogada.status()).toBe(401);
  });

  test("sem chave a API responde 401", async ({ request }) => {
    const r = await request.post("/api/v1/danfse", { data: "<x/>", headers: { "Content-Type": "application/xml" } });
    expect(r.status()).toBe(401);
  });
});
