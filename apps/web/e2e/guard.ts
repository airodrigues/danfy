/** Guarda pura contra o uso da service role dos testes contra produção. Sem efeitos colaterais. */
export interface AmbienteE2E {
  supabaseUrl: string;
  baseUrl?: string | undefined;
  /** DANFY_PROD_DB_REF: referência do projeto Supabase de produção (aparece no host da URL). */
  prodDbRef?: string | undefined;
  /** E2E_PROD_HOST: host(s) de produção do site, separados por vírgula. */
  prodHost?: string | undefined;
  /** CI (process.env.CI): com credenciais reais, a ausência de DANFY_PROD_DB_REF/E2E_PROD_HOST é erro (fail closed). */
  ci?: boolean | undefined;
}

function hostDe(url: string): string {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

/** Lança, sem fazer nenhuma requisição, se o ambiente parecer produção. */
export function garantirAmbienteNaoProducao(a: AmbienteE2E): void {
  const ref = (a.prodDbRef ?? "").trim().toLowerCase();
  if (a.ci && (!ref || !(a.prodHost ?? "").trim())) {
    throw new Error("Recusado: no CI, defina DANFY_PROD_DB_REF e E2E_PROD_HOST (variáveis do repositório) para os testes E2E.");
  }
  if (ref && a.supabaseUrl.toLowerCase().includes(ref)) {
    throw new Error("Recusado: E2E_SUPABASE_URL aponta para o projeto de produção (DANFY_PROD_DB_REF).");
  }
  const hosts = (a.prodHost ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  if (a.baseUrl && hosts.length > 0) {
    const h = hostDe(a.baseUrl);
    if (hosts.some((p) => h === p || h === hostDe(p))) {
      throw new Error("Recusado: E2E_BASE_URL aponta para um host de produção (E2E_PROD_HOST).");
    }
  }
}
