import { createHmac, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { garantirAmbienteNaoProducao } from "./guard";

// Todas as variáveis de ambiente dos testes ponta a ponta são lidas aqui. Valores nunca são impressos.

const env = (nome: string): string => (process.env[nome] ?? "").trim();

export const E2E = {
  /** O deploy alvo usa as chaves de teste do Turnstile (sempre aprovam); sem isso o envio anônimo é barrado. */
  turnstileBypass: env("E2E_TURNSTILE_BYPASS") !== "",
  supabaseUrl: env("E2E_SUPABASE_URL").replace(/\/+$/, ""),
  supabaseServiceRole: env("E2E_SUPABASE_SERVICE_ROLE_KEY"),
  userEmail: env("E2E_USER_EMAIL"),
  userPassword: env("E2E_USER_PASSWORD"),
  adminEmail: env("E2E_ADMIN_EMAIL"),
  adminPassword: env("E2E_ADMIN_PASSWORD"),
  adminTotpSecret: env("E2E_ADMIN_TOTP_SECRET"),
  xmlValidoPath: env("E2E_XML_VALIDO_PATH"),
} as const;

/** Admin API do Supabase disponível: usuários descartáveis, já confirmados, criados e apagados pelos testes. */
export const temAdminApi = E2E.supabaseUrl !== "" && E2E.supabaseServiceRole !== "";
/** Há como obter um usuário comum (criado na hora ou o fixo de E2E_USER_*). */
export const temUsuario = temAdminApi || (E2E.userEmail !== "" && E2E.userPassword !== "");
export const temAdmin = E2E.adminEmail !== "" && E2E.adminPassword !== "" && E2E.adminTotpSecret !== "";
export const temXmlValido = E2E.xmlValidoPath !== "";

export const MOTIVO = {
  conta: "requer E2E_SUPABASE_URL + E2E_SUPABASE_SERVICE_ROLE_KEY (ou E2E_USER_EMAIL + E2E_USER_PASSWORD) e um backend real",
  exclusao: "requer E2E_SUPABASE_URL + E2E_SUPABASE_SERVICE_ROLE_KEY (usuário descartável) e um backend real",
  admin: "requer E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD e E2E_ADMIN_TOTP_SECRET (admin com MFA) e um backend real",
  turnstile: "requer E2E_TURNSTILE_BYPASS (deploy com as chaves de teste do Turnstile) e um backend real",
  xml: "requer E2E_XML_VALIDO_PATH (XML real com assinatura válida) e um backend real",
} as const;

export interface UsuarioTeste {
  id?: string;
  email: string;
  senha: string;
  /** true = criado por nós e apagado no fim. */
  descartavel: boolean;
}

function guardaProducao(): void {
  garantirAmbienteNaoProducao({
    supabaseUrl: E2E.supabaseUrl,
    baseUrl: env("E2E_BASE_URL"),
    prodDbRef: env("DANFY_PROD_DB_REF"),
    prodHost: env("E2E_PROD_HOST"),
    ci: !!process.env["CI"],
  });
}

function cabecalhosAdmin(): Record<string, string> {
  return {
    apikey: E2E.supabaseServiceRole,
    Authorization: `Bearer ${E2E.supabaseServiceRole}`,
    "Content-Type": "application/json",
  };
}

/** Cria um usuário já confirmado pela Admin API (o gatilho do banco cria a organização). */
export async function criarUsuarioDescartavel(prefixo = "e2e"): Promise<UsuarioTeste> {
  if (!temAdminApi) throw new Error("Admin API do Supabase não configurada para os testes.");
  guardaProducao();
  const email = `${prefixo}-${Date.now()}-${randomBytes(4).toString("hex")}@example.com`;
  const senha = `Tt-${randomBytes(12).toString("base64url")}`;
  const r = await fetch(`${E2E.supabaseUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: cabecalhosAdmin(),
    body: JSON.stringify({ email, password: senha, email_confirm: true }),
  });
  if (!r.ok) throw new Error(`Falha ao criar usuário de teste (HTTP ${r.status}).`);
  const j = (await r.json()) as { id?: string };
  if (!j.id) throw new Error("Resposta sem id ao criar usuário de teste.");
  return { id: j.id, email, senha, descartavel: true };
}

/** Apaga o usuário descartável; tolera "já não existe" (por exemplo, após o teste de exclusão de conta). */
export async function apagarUsuario(u: UsuarioTeste | undefined): Promise<void> {
  if (!u?.descartavel || !u.id || !temAdminApi) return;
  guardaProducao();
  const r = await fetch(`${E2E.supabaseUrl}/auth/v1/admin/users/${u.id}`, {
    method: "DELETE",
    headers: cabecalhosAdmin(),
  });
  if (!r.ok && r.status !== 404) throw new Error(`Falha ao apagar usuário de teste (HTTP ${r.status}).`);
}

/** Usuário comum: descartável (Admin API) quando possível; senão o fixo de E2E_USER_*. */
export async function obterUsuarioTeste(): Promise<UsuarioTeste> {
  if (temAdminApi) return criarUsuarioDescartavel();
  return { email: E2E.userEmail, senha: E2E.userPassword, descartavel: false };
}

export function usuarioAdmin(): UsuarioTeste {
  return { email: E2E.adminEmail, senha: E2E.adminPassword, descartavel: false };
}

/** Entra pela tela de login e espera chegar à área logada. */
export async function entrar(page: Page, u: UsuarioTeste, locale: "pt" | "en" = "pt"): Promise<void> {
  await page.goto(locale === "pt" ? "/pt/entrar" : "/en/sign-in");
  await page.getByLabel(/^e-?mail/i).fill(u.email);
  await page.getByLabel(/^(senha|password)/i).fill(u.senha);
  await page.getByRole("button", { name: /^(entrar|sign in)$/i }).click();
  await page.waitForURL(/\/(pt|en)\/(app|admin)/, { timeout: 30_000 });
}

/** Código TOTP (RFC 6238: SHA-1, 6 dígitos, 30 s) a partir do segredo em base32. */
export function codigoTotp(segredoBase32: string, agora = Date.now()): string {
  const alfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of segredoBase32.replace(/[\s=-]/g, "").toUpperCase()) {
    const i = alfabeto.indexOf(c);
    if (i < 0) throw new Error("Segredo TOTP inválido.");
    bits += i.toString(2).padStart(5, "0");
  }
  const bytes = Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)),
  );
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(Math.floor(agora / 1000 / 30)));
  const h = createHmac("sha1", bytes).update(contador).digest();
  const off = (h[h.length - 1] ?? 0) & 0x0f;
  const n = (h.readUInt32BE(off) & 0x7fffffff) % 1_000_000;
  return String(n).padStart(6, "0");
}

/** Conclui o desafio de MFA se a tela de MFA do admin aparecer. */
export async function resolverMfaAdmin(page: Page): Promise<void> {
  await page.goto("/pt/admin");
  if (!/\/admin\/mfa/.test(page.url())) return;
  await page.getByLabel(/^c.digo/i).fill(codigoTotp(E2E.adminTotpSecret));
  await page.getByRole("button", { name: /^verificar$/i }).click();
  await page.waitForURL(/\/pt\/admin(?!\/mfa)/, { timeout: 30_000 });
}

/** Conteúdo do XML real, lido só do caminho informado na variável de ambiente (nunca copiado nem registrado). */
export async function lerXmlValido(): Promise<Buffer> {
  return readFile(E2E.xmlValidoPath);
}

/** DPS mínima (documento enviado antes da autorização): o servidor recusa com TIPO_NAO_SUPORTADO. */
export const XML_DPS = Buffer.from(
  '<?xml version="1.0" encoding="UTF-8"?><DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.00"><infDPS Id="DPS000000000000000000000000000000000000000000"><tpAmb>2</tpAmb></infDPS></DPS>',
);

export const XML_MALFORMADO = Buffer.from("<nota><aberta>sem fechar");

/** Fixa o tema por cookie antes da navegação (claro/escuro) para capturas determinísticas. */
export async function fixarTema(page: Page, tema: "light" | "dark"): Promise<void> {
  const base = (process.env["E2E_BASE_URL"] ?? `http://localhost:${process.env["E2E_PORT"] ?? 3100}`).replace(/\/+$/, "");
  await page.context().addCookies([{ name: "danfy-theme", value: tema, url: base }]);
}

/** Páginas públicas cobertas por captura visual e por axe. */
export const PAGINAS_PUBLICAS: ReadonlyArray<{ nome: string; caminho: string; temaAplicado?: false }> = [
  { nome: "home-pt", caminho: "/pt" },
  { nome: "home-en", caminho: "/en" },
  { nome: "docs-api", caminho: "/pt/docs/api" },
  { nome: "privacidade", caminho: "/pt/privacidade" },
  { nome: "termos", caminho: "/pt/termos" },
  { nome: "entrar", caminho: "/pt/entrar" },
  { nome: "cadastro", caminho: "/pt/cadastro" },
  // O 404 de caminhos sem idioma válido fica fora do layout [locale]: não tem tema escuro.
  { nome: "nao-encontrada", caminho: "/pt/nao-existe-mesmo", temaAplicado: false },
];

export const TEMAS = ["light", "dark"] as const;
export const LARGURAS = [
  { nome: "1280", width: 1280, height: 800 },
  { nome: "390", width: 390, height: 844 },
] as const;

/** Alertas da página, sem o anunciador de rotas do Next (que também tem role="alert", vazio). */
export const alertas = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

/** Abre contexto e página, roda o teste e fecha o contexto mesmo em falha. */
export async function comPagina(
  browser: Browser,
  opcoes: Parameters<Browser["newContext"]>[0],
  fn: (page: Page, ctx: BrowserContext) => Promise<void>,
): Promise<void> {
  // browser.newContext não herda o `use` da configuração: repete baseURL, idioma e fuso.
  const baseURL = (process.env["E2E_BASE_URL"] ?? `http://localhost:${process.env["E2E_PORT"] ?? 3100}`).replace(/\/+$/, "");
  const ctx = await browser.newContext({ baseURL, locale: "pt-BR", timezoneId: "America/Sao_Paulo", ...opcoes });
  try {
    await fn(await ctx.newPage(), ctx);
  } finally {
    await ctx.close();
  }
}
