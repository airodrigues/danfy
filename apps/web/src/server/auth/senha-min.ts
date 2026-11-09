/** Mínimo padrão (e piso em produção) do tamanho da senha. */
export const SENHA_MIN_PADRAO = 10;
const SENHA_MIN_LIMITE_INFERIOR = 6;
const SENHA_MIN_LIMITE_SUPERIOR = 72;

/**
 * Mínimo de caracteres da senha: `DANFY_SENHA_MIN` (inteiro 6..72; inválido ou ausente = 10).
 * Em produção (`DANFY_ENV=prod` ou `VERCEL_ENV=production`) nunca fica abaixo de 10.
 */
export function resolverSenhaMin(env: Record<string, string | undefined>): number {
  const bruto = env.DANFY_SENHA_MIN?.trim();
  let valor = SENHA_MIN_PADRAO;
  if (bruto && /^\d+$/.test(bruto)) {
    const n = Number(bruto);
    if (n >= SENHA_MIN_LIMITE_INFERIOR && n <= SENHA_MIN_LIMITE_SUPERIOR) valor = n;
  }
  const producao = env.DANFY_ENV === "prod" || env.VERCEL_ENV === "production";
  return producao ? Math.max(valor, SENHA_MIN_PADRAO) : valor;
}
