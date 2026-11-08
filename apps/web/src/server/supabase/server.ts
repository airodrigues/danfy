import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { ConfigSupabasePublica } from "./config";

export interface CookieParaGravar {
  name: string;
  value: string;
  options?: CookieOptions;
}

export interface AdaptadorCookies {
  getAll(): { name: string; value: string }[];
  setAll(cookies: CookieParaGravar[]): void;
}

/** Cliente do Supabase para o servidor, com o armazenamento de cookies injetado. */
export function criarSupabaseServidor(config: ConfigSupabasePublica, adaptador: AdaptadorCookies) {
  return createServerClient(config.url, config.anonKey, {
    cookies: { getAll: () => adaptador.getAll(), setAll: (c) => adaptador.setAll(c) },
  });
}

/** Cliente ligado aos cookies da requisição atual (componentes, Server Actions e route handlers). */
export async function criarSupabaseDoRequest(config: ConfigSupabasePublica) {
  const store = await cookies();
  return criarSupabaseServidor(config, {
    getAll: () => store.getAll().map(({ name, value }) => ({ name, value })),
    setAll(lista) {
      try {
        for (const { name, value, options } of lista) store.set(name, value, options);
      } catch {
        // Em Server Components os cookies são somente leitura; o proxy já renova a sessão.
      }
    },
  });
}
