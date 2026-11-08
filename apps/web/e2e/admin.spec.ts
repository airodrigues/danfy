import { expect, test } from "@playwright/test";
import {
  apagarUsuario,
  criarUsuarioDescartavel,
  entrar,
  MOTIVO,
  resolverMfaAdmin,
  temAdmin,
  temAdminApi,
  usuarioAdmin,
  type UsuarioTeste,
} from "./helpers";

test.describe("administração (backend real)", () => {
  test.skip(!temAdmin || !temAdminApi, `${MOTIVO.admin}; e ${MOTIVO.exclusao}`);
  test.use({ viewport: { width: 1280, height: 900 } });

  let pessoa: UsuarioTeste | undefined;

  test.beforeAll(async () => {
    pessoa = await criarUsuarioDescartavel("e2e-pedido");
  });
  test.afterAll(async () => {
    await apagarUsuario(pessoa);
  });

  test("admin com TOTP atende o pedido com 500 e o uso da pessoa mostra / 500", async ({ browser }) => {
    // 1) A pessoa envia o pedido.
    const ctxPessoa = await browser.newContext({ locale: "pt-BR" });
    const pgPessoa = await ctxPessoa.newPage();
    await entrar(pgPessoa, pessoa!);
    await pgPessoa.goto("/pt/app");
    await pgPessoa.getByRole("button", { name: /preciso de mais/i }).click();
    await pgPessoa.getByLabel(/volume mensal estimado/i).fill("500");
    await pgPessoa.getByRole("button", { name: /enviar pedido/i }).click();
    await expect(pgPessoa.getByText(/pedido enviado/i).first()).toBeVisible({ timeout: 15_000 });

    // 2) O admin (com MFA) atende com limite 500.
    const ctxAdmin = await browser.newContext({ locale: "pt-BR" });
    const pgAdmin = await ctxAdmin.newPage();
    await entrar(pgAdmin, usuarioAdmin());
    await resolverMfaAdmin(pgAdmin);
    await pgAdmin.goto("/pt/admin/pedidos?status=aberto");
    const linha = pgAdmin.getByRole("row").filter({ hasText: pessoa!.email });
    await linha.getByRole("button", { name: /^atender$/i }).click();
    await pgAdmin.getByLabel(/novo limite/i).fill("500");
    await pgAdmin.getByRole("button", { name: /^confirmar$/i }).click();
    await expect(pgAdmin.getByText(/pedido atendido/i)).toBeVisible({ timeout: 15_000 });

    // 3) O card de uso da pessoa passa a mostrar o novo limite.
    await pgPessoa.goto("/pt/app");
    await expect(pgPessoa.getByText(/de 500 gera..es/i)).toBeVisible();
    await ctxPessoa.close();
    await ctxAdmin.close();
  });
});
