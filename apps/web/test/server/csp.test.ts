import { describe, expect, it } from "vitest";
import { CABECALHOS_SEGURANCA, lerEnvCsp, montarCsp } from "../../src/server/csp";

const env = { supabaseUrl: "https://abc.supabase.co/" };
const diretiva = (csp: string, nome: string) =>
  csp
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${nome} `)) ?? "";

describe("montarCsp", () => {
  const csp = montarCsp("NONCE123", env);

  it("contém o nonce e frame-ancestors 'none'", () => {
    expect(csp).toContain("'nonce-NONCE123'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("diretivas do brief", () => {
    expect(diretiva(csp, "default-src")).toBe("default-src 'self'");
    expect(diretiva(csp, "script-src")).toBe(
      "script-src 'self' 'nonce-NONCE123' 'strict-dynamic' https://challenges.cloudflare.com",
    );
    expect(diretiva(csp, "style-src")).toBe("style-src 'self' 'unsafe-inline'");
    expect(diretiva(csp, "img-src")).toBe("img-src 'self' data: blob:");
    expect(diretiva(csp, "worker-src")).toBe("worker-src 'self' blob:");
    expect(diretiva(csp, "frame-src")).toBe("frame-src https://challenges.cloudflare.com");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(diretiva(csp, "connect-src")).toBe(
      "connect-src 'self' https://abc.supabase.co https://challenges.cloudflare.com",
    );
  });

  it("não usa unsafe-* em scripts", () => {
    expect(diretiva(csp, "script-src")).not.toMatch(/unsafe/);
  });

  it("desenvolvimento libera 'unsafe-eval' (o Next em dev avalia módulos com eval); produção não", () => {
    expect(diretiva(montarCsp("n", { ...env, dev: true }), "script-src")).toContain("'unsafe-eval'");
    expect(diretiva(montarCsp("n", { ...env, dev: false }), "script-src")).not.toContain("unsafe");
    expect(lerEnvCsp({ NODE_ENV: "development" }).dev).toBe(true);
    expect(lerEnvCsp({ NODE_ENV: "production" }).dev).toBeFalsy();
  });

  it("acrescenta o host do Sentry só quando há DSN válido", () => {
    const c = montarCsp("n", { ...env, sentryDsn: "https://chave@o123.ingest.sentry.io/456" });
    expect(diretiva(c, "connect-src")).toContain("https://o123.ingest.sentry.io");
    expect(diretiva(c, "connect-src")).not.toContain("chave");
    expect(diretiva(montarCsp("n", { ...env, sentryDsn: "lixo" }), "connect-src")).not.toContain("sentry");
  });

  it("sem URL do Supabase não emite origem vazia", () => {
    expect(diretiva(montarCsp("n", { supabaseUrl: "" }), "connect-src")).toBe(
      "connect-src 'self' https://challenges.cloudflare.com",
    );
  });
});

describe("cabeçalhos de segurança", () => {
  it("valores do brief", () => {
    expect(CABECALHOS_SEGURANCA).toEqual({
      "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
  });
});
