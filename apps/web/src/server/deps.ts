import { createClient } from "@supabase/supabase-js";
import { createDb, type Db } from "./db/client";
import type { GerarDeps } from "./generation";
import { createRenderPool, type RenderPool } from "./render/pool";
import { criarStorageSupabase, type PdfStorage } from "./storage";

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
    createClient(exigir("NEXT_PUBLIC_SUPABASE_URL"), exigir("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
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
