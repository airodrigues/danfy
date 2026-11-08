export interface ConfigSupabasePublica {
  url: string;
  anonKey: string;
}

/**
 * URL e chave anônima (ambas públicas). `null` quando não configuradas: em desenvolvimento sem contas
 * o site renderiza e a autenticação falha com mensagem, em vez de derrubar a página.
 * Usado também pelo proxy, que não pode importar `deps.ts` (banco, pool de render).
 */
export function lerConfigSupabasePublica(): ConfigSupabasePublica | null {
  const url = (process.env["NEXT_PUBLIC_SUPABASE_URL"] ?? "").trim();
  const anonKey = (process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"] ?? "").trim();
  return url && anonKey ? { url, anonKey } : null;
}
