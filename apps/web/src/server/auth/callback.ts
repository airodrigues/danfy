import { proximoSeguro } from "./proximo";

const ENTRAR = { pt: "/pt/entrar", en: "/en/sign-in" } as const;

/** Tipos de link de e-mail aceitos no `token_hash` (o Supabase usa `type` no verifyOtp). */
export const TIPOS_OTP = ["signup", "recovery", "email_change"] as const;
export type TipoOtp = (typeof TIPOS_OTP)[number];

export interface CallbackDeps {
  /** OAuth (PKCE) no mesmo navegador. */
  trocarCodigo: (code: string) => Promise<boolean>;
  /** Links de e-mail (confirmação, recuperação): funcionam em outro aparelho, sem o code verifier. */
  verificarOtp: (tokenHash: string, tipo: TipoOtp) => Promise<boolean>;
}

function redirecionar(url: URL): Response {
  return new Response(null, { status: 307, headers: { location: url.toString() } });
}

/** Cria a sessão por `token_hash`+`type` ou por `code` e redireciona; falhas voltam para a tela de entrar. */
export async function tratarCallback(req: Request, deps: CallbackDeps): Promise<Response> {
  const url = new URL(req.url);
  const next = proximoSeguro(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const tipo = url.searchParams.get("type");
  let ok = false;
  try {
    if (tokenHash && (TIPOS_OTP as readonly string[]).includes(tipo ?? "")) {
      ok = await deps.verificarOtp(tokenHash, tipo as TipoOtp);
    } else if (code) {
      ok = await deps.trocarCodigo(code);
    }
  } catch {
    ok = false;
  }
  if (ok) return redirecionar(new URL(next, url.origin));
  const locale = /^\/en(\/|$|\?)/.test(next) ? "en" : "pt";
  const destino = new URL(ENTRAR[locale], url.origin);
  destino.searchParams.set("erro", "callback");
  return redirecionar(destino);
}
