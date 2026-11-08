import { createServerClient } from "@supabase/ssr";
import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { lerConfigSupabasePublica } from "./server/supabase/config";

// Encadeia next-intl e a renovação de sessão do Supabase. CSP com nonce entra na Tarefa 21.
const intl = createMiddleware(routing);

export default async function proxy(request: NextRequest) {
  const response = await intl(request);

  const config = lerConfigSupabasePublica();
  // Sem cookies de sessão (visitante anônimo) não há o que renovar: evita uma ida ao Auth por requisição.
  if (!config || !request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return response;

  try {
    const supabase = createServerClient(config.url, config.anonKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(lista, cabecalhos) {
          for (const { name, value, options } of lista) response.cookies.set(name, value, options);
          for (const [chave, valor] of Object.entries(cabecalhos)) response.headers.set(chave, valor);
        },
      },
    });
    // getUser() valida o token no Auth e, se preciso, renova e regrava os cookies via setAll.
    await supabase.auth.getUser();
  } catch {
    // Falha de rede no Auth não pode derrubar páginas públicas.
  }
  return response;
}

export const config = {
  // Tudo, exceto API (só chaves de API), auth, internos do Next e arquivos estáticos.
  matcher: ["/((?!api|auth|_next|_vercel|opengraph-image|.*\\..*).*)"],
};
