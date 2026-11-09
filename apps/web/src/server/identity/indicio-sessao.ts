/**
 * Indício barato de sessão: existe o cookie de autenticação do Supabase (`sb-<ref>-auth-token`, inteiro ou
 * dividido em `.0`, `.1`…). Serve só para a interface das páginas públicas (mostrar "Minha conta" no lugar de
 * "Entrar"); nenhuma decisão de acesso usa isto — as páginas e ações logadas validam a sessão de verdade.
 */
export function temIndicioDeSessao(nomesDeCookies: readonly string[]): boolean {
  return nomesDeCookies.some((n) => /^sb-[a-z0-9]+-auth-token(\.\d+)?$/.test(n));
}
