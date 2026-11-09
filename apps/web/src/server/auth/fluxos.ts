import { SENHA_MIN_PADRAO } from "./senha-min";

/** Mínimo padrão; o efetivo vem de `deps.senhaMin` (configurável por ambiente). */
export const SENHA_MIN = SENHA_MIN_PADRAO;

export type ErroAuth = "TURNSTILE" | "SENHA_CURTA" | "SENHA_FRACA" | "EMAIL_INVALIDO" | "SEM_SESSAO" | "GENERICO";
/** `logado`: o cadastro já criou a sessão (projeto Supabase sem "Confirm email"); a interface vai direto ao app. */
export type ResultadoAuth = { ok: true; logado?: true } | { ok: false; erro: ErroAuth };

type ErroSupabase = { code?: string } | null;

/**
 * O Turnstile é validado pelo próprio Supabase Auth (CAPTCHA nativo, secret configurada no painel):
 * o token chega como `options.captchaToken`. Não há siteverify nosso nestes caminhos porque o token
 * é de uso único. Aqui só se exige que ele exista.
 */
export interface AuthFluxoDeps {
  signUp(args: {
    email: string;
    password: string;
    options: { data: { idioma: string }; emailRedirectTo: string; captchaToken: string };
  }): Promise<{ data?: { session: unknown } | null; error: ErroSupabase }>;
  resetPasswordForEmail(email: string, opts: { redirectTo: string; captchaToken: string }): Promise<{ error: ErroSupabase }>;
  updateUser(args: { password: string }): Promise<{ error: ErroSupabase }>;
  siteUrl: string;
  /** Mínimo de caracteres da senha neste ambiente (ver `resolverSenhaMin`). */
  senhaMin: number;
}

export interface EntradaAuth {
  email: unknown;
  senha?: unknown;
  token: unknown;
  locale: unknown;
}

const NOVA_SENHA: Record<"pt" | "en", string> = { pt: "/pt/recuperar-senha/nova", en: "/en/reset-password/new" };

/** Destino do link do e-mail: o template do Supabase usa `{{ .SiteURL }}`; este é o `redirectTo` equivalente. */
function callback(siteUrl: string, next: string): string {
  return `${siteUrl}/auth/callback?next=${encodeURIComponent(next)}`;
}

function emailValido(v: unknown): v is string {
  return typeof v === "string" && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

function tokenDe(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

function senhaCurta(v: unknown, min: number): boolean {
  return typeof v !== "string" || v.length < min;
}

function erroDe(error: NonNullable<ErroSupabase>): ErroAuth {
  if (error.code === "weak_password") return "SENHA_FRACA";
  if (error.code === "captcha_failed") return "TURNSTILE";
  return "GENERICO";
}

export async function cadastrarUsuario(entrada: EntradaAuth, deps: AuthFluxoDeps): Promise<ResultadoAuth> {
  const locale = entrada.locale === "en" ? "en" : "pt";
  if (!emailValido(entrada.email)) return { ok: false, erro: "EMAIL_INVALIDO" };
  if (typeof entrada.senha !== "string" || senhaCurta(entrada.senha, deps.senhaMin)) return { ok: false, erro: "SENHA_CURTA" };
  const captchaToken = tokenDe(entrada.token);
  if (!captchaToken) return { ok: false, erro: "TURNSTILE" };
  try {
    const { data, error } = await deps.signUp({
      email: entrada.email,
      password: entrada.senha,
      options: {
        data: { idioma: locale },
        emailRedirectTo: callback(deps.siteUrl, `/${locale}/app?conta=nova`),
        captchaToken,
      },
    });
    if (error) return { ok: false, erro: erroDe(error) };
    return data?.session ? { ok: true, logado: true } : { ok: true };
  } catch {
    return { ok: false, erro: "GENERICO" };
  }
}

/** Recuperação: não revela se o e-mail existe (usuário inexistente responde como sucesso). */
export async function recuperarSenha(entrada: EntradaAuth, deps: AuthFluxoDeps): Promise<ResultadoAuth> {
  const locale = entrada.locale === "en" ? "en" : "pt";
  if (!emailValido(entrada.email)) return { ok: false, erro: "EMAIL_INVALIDO" };
  const captchaToken = tokenDe(entrada.token);
  if (!captchaToken) return { ok: false, erro: "TURNSTILE" };
  try {
    const { error } = await deps.resetPasswordForEmail(entrada.email, {
      redirectTo: callback(deps.siteUrl, NOVA_SENHA[locale]),
      captchaToken,
    });
    if (!error || error.code === "user_not_found") return { ok: true };
    return { ok: false, erro: erroDe(error) };
  } catch {
    return { ok: false, erro: "GENERICO" };
  }
}

/** Nova senha (sessão de recuperação nos cookies): o mínimo é imposto aqui, não só no formulário. */
export async function definirNovaSenha(entrada: { senha: unknown }, deps: AuthFluxoDeps): Promise<ResultadoAuth> {
  if (typeof entrada.senha !== "string" || senhaCurta(entrada.senha, deps.senhaMin)) return { ok: false, erro: "SENHA_CURTA" };
  try {
    const { error } = await deps.updateUser({ password: entrada.senha });
    if (!error) return { ok: true };
    if (error.code === "weak_password") return { ok: false, erro: "SENHA_FRACA" };
    if (error.code === "same_password") return { ok: false, erro: "SENHA_FRACA" };
    return { ok: false, erro: "SEM_SESSAO" };
  } catch {
    return { ok: false, erro: "GENERICO" };
  }
}
