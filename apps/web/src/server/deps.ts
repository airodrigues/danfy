import type { TipoOtp } from "./auth/callback";
import type { AuthFluxoDeps } from "./auth/fluxos";
import { resolverSenhaMin } from "./auth/senha-min";
import { usuarioSemVinculo, type AuthAdmin } from "./account";
import { createDb, type Db } from "./db/client";
import { criarEnviadorResend, criarEnviadorSemEnvio, type EnviadorEmail } from "./email";
import type { GerarDeps } from "./generation";
import type { SupabaseMfaLike } from "./identity/mfa";
import type { ResolverSessao } from "./identity/session";
import { criarResolverSessao } from "./identity/session-supabase";
import { verificarTurnstile } from "./identity/turnstile";
import { createRenderPool, type RenderPool } from "./render/pool";
import { criarStorageSupabase, type PdfStorage } from "./storage";
import { criarSupabaseAdmin } from "./supabase/admin";
import { lerConfigSupabasePublica, type ConfigSupabasePublica } from "./supabase/config";
import { criarSupabaseDoRequest } from "./supabase/server";
import type { WebDanfseDeps } from "./web/danfse";

// Único módulo que lê process.env. Tudo é construído sob demanda: o `next build` não tem ambiente
// e nada aqui pode lançar na importação.

function exigir(nome: string): string {
  const v = process.env[nome];
  if (!v) throw new Error(`Variável de ambiente ausente: ${nome}`);
  return v;
}

let db: Db | undefined;
let storage: PdfStorage | undefined;
let pool: RenderPool | undefined;

export function obterDb(): Db {
  return (db ??= createDb(exigir("DATABASE_URL")));
}

export function obterStorage(): PdfStorage {
  return (storage ??= criarStorageSupabase(
    criarSupabaseAdmin(exigir("NEXT_PUBLIC_SUPABASE_URL"), exigir("SUPABASE_SERVICE_ROLE_KEY")),
  ));
}

/** Auth Admin (service role): só para excluir o usuário na exclusão de conta. Usuário já ausente conta como feito. */
export function obterAuthAdmin(): AuthAdmin {
  const admin = criarSupabaseAdmin(exigir("NEXT_PUBLIC_SUPABASE_URL"), exigir("SUPABASE_SERVICE_ROLE_KEY"));
  return {
    async deleteUser(id) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && (error as { code?: string }).code !== "user_not_found") throw new Error("auth:deleteUser");
    },
  };
}

export function obterPool(): RenderPool {
  return (pool ??= createRenderPool());
}

export function obterDeps(): GerarDeps {
  return { db: obterDb(), storage: obterStorage(), render: obterPool().executar, agora: () => new Date() };
}

/** Resend quando há RESEND_API_KEY; sem ela (desenvolvimento) só registra `email_nao_enviado`. */
export function obterEnviadorEmail(): EnviadorEmail {
  const apiKey = (process.env["RESEND_API_KEY"] ?? "").trim();
  if (!apiKey) return criarEnviadorSemEnvio();
  return criarEnviadorResend({ apiKey, from: exigir("EMAIL_FROM"), fetch });
}

/** Destino dos avisos ao administrador; vazio em desenvolvimento. */
export function obterAdminNotifyEmail(): string {
  return (process.env["ADMIN_NOTIFY_EMAIL"] ?? "").trim();
}

/** Segredo do cron de retenção; vazio = nenhuma chamada é autorizada. */
export function obterCronSecret(): string {
  return (process.env["CRON_SECRET"] ?? "").trim();
}

export function obterSiteUrl(): string {
  const explicita = (process.env["NEXT_PUBLIC_SITE_URL"] ?? "").trim().replace(/\/+$/, "");
  if (explicita) return explicita;
  const vercel = (process.env["VERCEL_URL"] ?? "").trim().replace(/\/+$/, "");
  if (vercel) return `https://${vercel}`;
  if (process.env["NODE_ENV"] !== "production") return "http://localhost:3000";
  throw new Error("NEXT_PUBLIC_SITE_URL não configurada");
}

/** Chave pública do Turnstile; vazia em desenvolvimento sem contas (o widget então não é renderizado). */
export function obterTurnstileSiteKey(): string {
  return (process.env["NEXT_PUBLIC_TURNSTILE_SITE_KEY"] ?? "").trim();
}

/** Configuração pública do Supabase (URL + chave anônima) ou `null` se ausente. */
export function obterSupabasePublico(): ConfigSupabasePublica | null {
  return lerConfigSupabasePublica();
}

/**
 * Sessão real: cookies do Supabase (`getUser()` valida o JWT) + organização/perfil pelo banco.
 * Sem configuração do Supabase, ninguém está logado (o site continua atendendo anônimos).
 */
export function obterResolverSessao(): ResolverSessao {
  const config = obterSupabasePublico();
  if (!config) return async () => null;
  return criarResolverSessao({ supabase: () => criarSupabaseDoRequest(config), db: obterDb() });
}

/** Dependências das Server Actions de cadastro, recuperação e nova senha (lançam se faltar configuração). */
export async function obterDepsAuth(): Promise<AuthFluxoDeps> {
  const config = obterSupabasePublico();
  if (!config) throw new Error("Supabase não configurado");
  const supabase = await criarSupabaseDoRequest(config);
  return {
    // Turnstile: validado pelo Supabase Auth (CAPTCHA nativo) via options.captchaToken.
    signUp: (args) => supabase.auth.signUp(args),
    resetPasswordForEmail: (email, opts) => supabase.auth.resetPasswordForEmail(email, opts),
    updateUser: (args) => supabase.auth.updateUser(args),
    siteUrl: obterSiteUrl(),
    senhaMin: obterSenhaMin(),
  };
}

/** Mínimo de caracteres da senha (DANFY_SENHA_MIN; produção nunca abaixo de 10). */
export function obterSenhaMin(): number {
  return resolverSenhaMin(process.env);
}

/** Link de e-mail (confirmação, recuperação): cria a sessão por token_hash, sem depender do code verifier. */
export async function verificarOtpPorSessao(tokenHash: string, tipo: TipoOtp): Promise<boolean> {
  const config = obterSupabasePublico();
  if (!config) return false;
  const supabase = await criarSupabaseDoRequest(config);
  const { error } = await supabase.auth.verifyOtp({ type: tipo, token_hash: tokenHash });
  return !error;
}

/** Encerra a sessão do Supabase (limpa os cookies da requisição). Sem configuração, não há o que encerrar. */
export async function encerrarSessao(): Promise<void> {
  const config = obterSupabasePublico();
  if (!config) return;
  const supabase = await criarSupabaseDoRequest(config);
  await supabase.auth.signOut();
}

/** Cliente do Supabase da requisição atual, restrito ao MFA (cookies renovados na verificação). */
export async function obterSupabaseMfa(): Promise<SupabaseMfaLike> {
  const config = obterSupabasePublico();
  if (!config) throw new Error("Supabase não configurado");
  return (await criarSupabaseDoRequest(config)) as unknown as SupabaseMfaLike;
}

/** Usuário validado pelo Auth (`getUser()`), independentemente de ter organização. */
export async function obterUsuarioAuth(): Promise<{ id: string; email: string } | null> {
  const config = obterSupabasePublico();
  if (!config) return null;
  const supabase = await criarSupabaseDoRequest(config);
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? "" };
}

/** Autenticado no Auth mas sem nenhum vínculo: sobrou de uma exclusão de conta interrompida. */
export async function usuarioAutenticadoSemOrganizacao(): Promise<boolean> {
  try {
    const u = await obterUsuarioAuth();
    return u !== null && (await usuarioSemVinculo(obterDb(), u.id));
  } catch {
    return false;
  }
}

/** A pessoa entra com e-mail e senha? Só então faz sentido oferecer "alterar senha". */
export async function temIdentidadeDeEmail(): Promise<boolean> {
  const config = obterSupabasePublico();
  if (!config) return false;
  const supabase = await criarSupabaseDoRequest(config);
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return false;
  if (user.identities?.some((i) => i.provider === "email")) return true;
  const providers = (user.app_metadata as { providers?: unknown } | undefined)?.providers;
  return Array.isArray(providers) && providers.includes("email");
}

/** Troca do código OAuth por sessão (rota /auth/callback). */
export async function trocarCodigoPorSessao(code: string): Promise<boolean> {
  const config = obterSupabasePublico();
  if (!config) return false;
  const supabase = await criarSupabaseDoRequest(config);
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  return !error;
}

export function obterDepsWeb(): WebDanfseDeps {
  const secret = exigir("TURNSTILE_SECRET_KEY");
  return {
    ...obterDeps(),
    resolverSessao: obterResolverSessao(),
    turnstile: (token, ip) => verificarTurnstile(token, ip, { secret, fetch }),
    ipSecret: exigir("IP_HMAC_SECRET"),
  };
}
