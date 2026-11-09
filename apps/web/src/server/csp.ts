export interface EnvCsp {
  supabaseUrl: string;
  sentryDsn?: string;
  /** Só em `next dev`: o webpack de desenvolvimento avalia módulos com eval. Nunca em produção. */
  dev?: boolean;
}

/** Origem (`https://host`) de uma URL, ou `undefined` se inválida/vazia. */
function origem(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

const TURNSTILE = "https://challenges.cloudflare.com";

/**
 * CSP por requisição. `'strict-dynamic'` faz os scripts carregados por scripts com nonce herdarem a confiança
 * (os chunks do Next); `'self'` e a origem do Turnstile ficam como fallback de navegadores antigos.
 * style-src com 'unsafe-inline': o UI5 injeta <style> e usa constructable stylesheets.
 * Insights da Vercel (`/_vercel/insights`) é da mesma origem, coberto por 'self'.
 */
export function montarCsp(nonce: string, env: EnvCsp): string {
  const connect = ["'self'", origem(env.supabaseUrl), TURNSTILE, origem(env.sentryDsn)].filter(
    (x): x is string => !!x,
  );
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${env.dev ? " 'unsafe-eval'" : ""} ${TURNSTILE}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "worker-src 'self' blob:",
    `connect-src ${connect.join(" ")}`,
    `frame-src ${TURNSTILE}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export const CABECALHOS_SEGURANCA: Record<string, string> = {
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

/**
 * Lê só variáveis públicas (as mesmas que o navegador recebe), para o proxy não importar `deps.ts`.
 * O host do Sentry vem do DSN público: é o navegador que envia eventos.
 */
export function lerEnvCsp(env: Record<string, string | undefined> = process.env): EnvCsp {
  const sentryDsn = (env["NEXT_PUBLIC_SENTRY_DSN"] ?? "").trim();
  return {
    supabaseUrl: (env["NEXT_PUBLIC_SUPABASE_URL"] ?? "").trim(),
    ...(sentryDsn ? { sentryDsn } : {}),
    ...(env["NODE_ENV"] === "development" ? { dev: true } : {}),
  };
}
