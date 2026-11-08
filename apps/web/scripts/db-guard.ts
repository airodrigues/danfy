type Env = Record<string, string | undefined>;

/**
 * "Produção" = `DANFY_ENV=prod` OU o host ou o usuário do DATABASE_URL contém `DANFY_PROD_DB_REF`
 * (o ref do projeto Supabase de produção; na conexão direta ele vem no host `db.<ref>.supabase.co`,
 * no pooler vem no usuário `postgres.<ref>`). Dois sinais independentes, para que um
 * `.env.local` apontado por engano para produção ainda seja pego.
 */
export function ehProducao(env: Env, databaseUrl: string): boolean {
  if (env.DANFY_ENV === "prod") return true;
  const ref = env.DANFY_PROD_DB_REF;
  if (!ref) return false;
  try {
    const u = new URL(databaseUrl);
    return u.hostname.includes(ref) || decodeURIComponent(u.username).includes(ref);
  } catch {
    return databaseUrl.includes(ref);
  }
}

/** Lança se o alvo for produção sem `--prod`, ou se `--prod` vier sem o ambiente marcado. */
export function verificarAlvo(env: Env, databaseUrl: string, argv: string[]): void {
  const prod = ehProducao(env, databaseUrl);
  const flag = argv.includes("--prod");
  if (prod && !flag) {
    throw new Error("O alvo é produção: repita o comando com --prod se for intencional.");
  }
  if (flag && !prod) {
    throw new Error("--prod exige DANFY_ENV=prod (ou DANFY_PROD_DB_REF casando com o host ou o usuário do DATABASE_URL).");
  }
}
