type Env = Record<string, string | undefined>;

/**
 * "Produção" = `DANFY_ENV=prod` OU o host do DATABASE_URL contém `DANFY_PROD_DB_REF`
 * (o ref do projeto Supabase de produção). Dois sinais independentes, para que um
 * `.env.local` apontado por engano para produção ainda seja pego.
 */
export function ehProducao(env: Env, databaseUrl: string): boolean {
  if (env.DANFY_ENV === "prod") return true;
  const ref = env.DANFY_PROD_DB_REF;
  if (!ref) return false;
  try {
    return new URL(databaseUrl).hostname.includes(ref);
  } catch {
    return databaseUrl.includes(ref);
  }
}

/** Lança se o alvo for produção sem `--prod`, ou se `--prod` vier sem o ambiente marcado. */
export function verificarAlvo(env: Env, databaseUrl: string, argv: string[]): void {
  const prod = ehProducao(env, databaseUrl);
  const flag = argv.includes("--prod");
  if (prod && !flag) {
    throw new Error("O alvo é produção: repita com --prod (pnpm db:migrate:prod) se for intencional.");
  }
  if (flag && !prod) {
    throw new Error("--prod exige DANFY_ENV=prod (ou DANFY_PROD_DB_REF casando com o host do DATABASE_URL).");
  }
}
