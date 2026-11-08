import { createServerClient, type CookieOptions } from "@supabase/ssr";
import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { CABECALHOS_SEGURANCA, lerEnvCsp, montarCsp } from "./server/csp";
import { lerConfigSupabasePublica } from "./server/supabase/config";

// Encadeia a renovação de sessão do Supabase, o next-intl e a CSP com nonce por requisição.
const intl = createMiddleware(routing);

interface CookieRenovado {
  name: string;
  value: string;
  options?: CookieOptions;
}

export default async function proxy(request: NextRequest) {
  const config = lerConfigSupabasePublica();
  const renovados: CookieRenovado[] = [];
  const cabecalhos: Record<string, string> = {};

  // Sem cookies de sessão (visitante anônimo) não há o que renovar: evita uma ida ao Auth por requisição.
  if (config && request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    try {
      const supabase = createServerClient(config.url, config.anonKey, {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll(lista, extras) {
            // Padrão do @supabase/ssr: grava também na requisição, para que o restante desta mesma
            // requisição (componentes, Server Actions, resolver de sessão) já veja os tokens novos.
            for (const c of lista) {
              request.cookies.set(c.name, c.value);
              renovados.push(c);
            }
            Object.assign(cabecalhos, extras);
          },
        },
      });
      // getUser() valida o token no Auth e, se preciso, renova e regrava os cookies via setAll.
      await supabase.auth.getUser();
    } catch {
      // Falha de rede no Auth não pode derrubar páginas públicas.
    }
  }

  // O next-intl monta a resposta a partir de request.headers (já com o cookie renovado) e a repassa
  // adiante como override de cabeçalhos da requisição.
  // O layout da área logada usa o caminho original para montar o `next` do redirecionamento.
  // Nonce por requisição: o Next lê o nonce do cabeçalho CSP da requisição e o aplica aos seus scripts;
  // `x-nonce` serve aos <script> inline nossos (tema, JSON-LD).
  const nonce = btoa(crypto.randomUUID());
  const csp = montarCsp(nonce, lerEnvCsp());
  request.headers.set("x-nonce", nonce);
  request.headers.set("content-security-policy", csp);
  request.headers.set("x-danfy-caminho", request.nextUrl.pathname + request.nextUrl.search);
  const response = await intl(request);
  for (const { name, value, options } of renovados) response.cookies.set(name, value, options);
  for (const [chave, valor] of Object.entries(cabecalhos)) response.headers.set(chave, valor);
  response.headers.set("Content-Security-Policy", csp);
  for (const [chave, valor] of Object.entries(CABECALHOS_SEGURANCA)) response.headers.set(chave, valor);
  return response;
}

export const config = {
  // Tudo, exceto API (só chaves de API), auth, internos do Next e arquivos estáticos.
  matcher: ["/((?!api|auth|_next|_vercel|opengraph-image|.*\\..*).*)"],
};
