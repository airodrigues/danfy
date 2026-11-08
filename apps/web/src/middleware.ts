import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

// Nesta tarefa só o next-intl. CSP com nonce e sessão Supabase entram depois.
export default createMiddleware(routing);

export const config = {
  // Tudo, exceto API, auth, internos do Next e arquivos estáticos.
  matcher: ["/((?!api|auth|_next|_vercel|opengraph-image|.*\\..*).*)"],
};
