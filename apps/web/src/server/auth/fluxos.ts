export const SENHA_MIN = 10;

export type ErroAuth = "TURNSTILE" | "SENHA_CURTA" | "SENHA_FRACA" | "EMAIL_INVALIDO" | "GENERICO";
export type ResultadoAuth = { ok: true } | { ok: false; erro: ErroAuth };

type ErroSupabase = { code?: string } | null;

export interface AuthFluxoDeps {
  /** Valida o token do Turnstile; lança se ausente/inválido. */
  turnstile(token: string | undefined): Promise<void>;
  signUp(args: {
    email: string;
    password: string;
    options: { data: { idioma: string }; emailRedirectTo: string };
  }): Promise<{ error: ErroSupabase }>;
  resetPasswordForEmail(email: string, opts: { redirectTo: string }): Promise<{ error: ErroSupabase }>;
  siteUrl: string;
}

export interface EntradaAuth {
  email: unknown;
  senha?: unknown;
  token: unknown;
  locale: unknown;
}

const NOVA_SENHA: Record<"pt" | "en", string> = { pt: "/pt/recuperar-senha/nova", en: "/en/reset-password/new" };

function callback(siteUrl: string, next: string): string {
  return `${siteUrl}/auth/callback?next=${encodeURIComponent(next)}`;
}

function emailValido(v: unknown): v is string {
  return typeof v === "string" && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

async function verificar(deps: AuthFluxoDeps, token: unknown): Promise<boolean> {
  try {
    await deps.turnstile(typeof token === "string" && token ? token : undefined);
    return true;
  } catch {
    return false;
  }
}

/** Cadastro: valida entrada, depois Turnstile no servidor, só então `signUp`. */
export async function cadastrarUsuario(entrada: EntradaAuth, deps: AuthFluxoDeps): Promise<ResultadoAuth> {
  const locale = entrada.locale === "en" ? "en" : "pt";
  if (!emailValido(entrada.email)) return { ok: false, erro: "EMAIL_INVALIDO" };
  if (typeof entrada.senha !== "string" || entrada.senha.length < SENHA_MIN) return { ok: false, erro: "SENHA_CURTA" };
  if (!(await verificar(deps, entrada.token))) return { ok: false, erro: "TURNSTILE" };
  try {
    const { error } = await deps.signUp({
      email: entrada.email,
      password: entrada.senha,
      options: {
        data: { idioma: locale },
        emailRedirectTo: callback(deps.siteUrl, `/${locale}/app?conta=nova`),
      },
    });
    if (!error) return { ok: true };
    return { ok: false, erro: error.code === "weak_password" ? "SENHA_FRACA" : "GENERICO" };
  } catch {
    return { ok: false, erro: "GENERICO" };
  }
}

/** Recuperação: não revela se o e-mail existe (usuário inexistente responde como sucesso). */
export async function recuperarSenha(entrada: EntradaAuth, deps: AuthFluxoDeps): Promise<ResultadoAuth> {
  const locale = entrada.locale === "en" ? "en" : "pt";
  if (!emailValido(entrada.email)) return { ok: false, erro: "EMAIL_INVALIDO" };
  if (!(await verificar(deps, entrada.token))) return { ok: false, erro: "TURNSTILE" };
  try {
    const { error } = await deps.resetPasswordForEmail(entrada.email, {
      redirectTo: callback(deps.siteUrl, NOVA_SENHA[locale]),
    });
    if (!error || error.code === "user_not_found") return { ok: true };
    return { ok: false, erro: "GENERICO" };
  } catch {
    return { ok: false, erro: "GENERICO" };
  }
}
