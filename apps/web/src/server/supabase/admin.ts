import { createClient } from "@supabase/supabase-js";

/** Cliente com a service role: só no servidor, nunca com sessão de usuário. */
export function criarSupabaseAdmin(url: string, serviceRoleKey: string) {
  return createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
}
