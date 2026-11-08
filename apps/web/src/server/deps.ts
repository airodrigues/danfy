import { headers } from "next/headers";
import type { AuthFluxoDeps } from "./auth/fluxos";
import { createDb, type Db } from "./db/client";
import type { GerarDeps } from "./generation";
import { ipDaRequisicao } from "./identity/ip";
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

export function obterPool(): RenderPool {
  return (pool ??= createRenderPool());
}

export function obterDeps(): GerarDeps {
  return { db: obterDb(), storage: obterStorage(), render: obterPool().executar, agora: () => new Date() };
}

export function obterSiteUrl(): string {
  return (process.env["NEXT_PUBLIC_SITE_URL"] ?? "").trim().replace(/\/+$/, "") || "https://danfy.com.br";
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

/** Dependências das Server Actions de cadastro e recuperação (lançam se faltar configuração). */
export async function obterDepsAuth(): Promise<AuthFluxoDeps> {
  const config = obterSupabasePublico();
  if (!config) throw new Error("Supabase não configurado");
  const secret = exigir("TURNSTILE_SECRET_KEY");
  const ip = ipDaRequisicao(await headers());
  const supabase = await criarSupabaseDoRequest(config);
  return {
    turnstile: (token) => verificarTurnstile(token, ip, { secret, fetch }),
    signUp: (args) => supabase.auth.signUp(args),
    resetPasswordForEmail: (email, opts) => supabase.auth.resetPasswordForEmail(email, opts),
    siteUrl: obterSiteUrl(),
  };
}

/** Troca do código OAuth/confirmação por sessão (rota /auth/callback). */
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
