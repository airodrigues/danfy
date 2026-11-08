import { createBrowserClient } from "@supabase/ssr";
import type { ConfigSupabasePublica } from "./config";

/** Cliente do navegador (cookies via document.cookie, PKCE). A configuração vem por props do servidor. */
export function criarSupabaseNavegador(config: ConfigSupabasePublica) {
  return createBrowserClient(config.url, config.anonKey);
}
