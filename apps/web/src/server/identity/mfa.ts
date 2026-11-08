type Resultado<T> = Promise<{ data: T | null; error: unknown }>;

/** Subconjunto estrutural do cliente do Supabase usado no MFA (permite simular nos testes). */
export interface SupabaseMfaLike {
  auth: {
    mfa: {
      listFactors(): Resultado<{ all: { id: string; factor_type: string; status: string }[] }>;
      enroll(p: { factorType: "totp" }): Resultado<{ id: string; totp: { qr_code: string; secret: string; uri: string } }>;
      unenroll(p: { factorId: string }): Resultado<unknown>;
      challenge(p: { factorId: string }): Resultado<{ id: string }>;
      verify(p: { factorId: string; challengeId: string; code: string }): Resultado<unknown>;
    };
  };
}

export type EstadoMfa = { modo: "cadastro" } | { modo: "desafio"; fatorId: string };

async function fatoresTotp(supabase: SupabaseMfaLike) {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error || !data) throw new Error("MFA_LISTAR");
  return data.all.filter((f) => f.factor_type === "totp");
}

/** Sem fator TOTP verificado: cadastro. Com fator: desafio. */
export async function estadoMfa(supabase: SupabaseMfaLike): Promise<EstadoMfa> {
  const verificado = (await fatoresTotp(supabase)).find((f) => f.status === "verified");
  return verificado ? { modo: "desafio", fatorId: verificado.id } : { modo: "cadastro" };
}

/**
 * Inicia o cadastro: descarta fatores pendentes de tentativas anteriores e pede um novo.
 * `qr` é o data URI SVG devolvido pelo Supabase (vai direto num `<img>`).
 */
export async function cadastrarTotp(supabase: SupabaseMfaLike): Promise<{ fatorId: string; qr: string; segredo: string }> {
  const fatores = await fatoresTotp(supabase);
  if (fatores.some((f) => f.status === "verified")) throw new Error("MFA_JA_CADASTRADO");
  for (const f of fatores) await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp" });
  if (error || !data) throw new Error("MFA_CADASTRAR");
  return { fatorId: data.id, qr: data.totp.qr_code, segredo: data.totp.secret };
}

/** Desafio + verificação do código; ao dar certo a sessão passa a aal2 (cookies renovados pelo cliente). */
export async function verificarTotp(supabase: SupabaseMfaLike, fatorId: string, codigo: string): Promise<boolean> {
  if (!/^\d{6}$/.test(codigo)) return false;
  const desafio = await supabase.auth.mfa.challenge({ factorId: fatorId });
  if (desafio.error || !desafio.data) return false;
  const r = await supabase.auth.mfa.verify({ factorId: fatorId, challengeId: desafio.data.id, code: codigo });
  return !r.error;
}
