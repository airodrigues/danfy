import { proximoSeguro } from "./proximo";

const ENTRAR = { pt: "/pt/entrar", en: "/en/sign-in" } as const;

function redirecionar(url: URL): Response {
  return new Response(null, { status: 307, headers: { location: url.toString() } });
}

/** Troca o código OAuth/confirmação por sessão e redireciona; falhas voltam para a tela de entrar. */
export async function tratarCallback(
  req: Request,
  deps: { trocarCodigo: (code: string) => Promise<boolean> },
): Promise<Response> {
  const url = new URL(req.url);
  const next = proximoSeguro(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  let ok = false;
  if (code) {
    try {
      ok = await deps.trocarCodigo(code);
    } catch {
      ok = false;
    }
  }
  if (ok) return redirecionar(new URL(next, url.origin));
  const locale = /^\/en(\/|$|\?)/.test(next) ? "en" : "pt";
  const destino = new URL(ENTRAR[locale], url.origin);
  destino.searchParams.set("erro", "callback");
  return redirecionar(destino);
}
