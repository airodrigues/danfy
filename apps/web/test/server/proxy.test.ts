import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Simula o @supabase/ssr: getUser "renova" o token e grava os cookies novos via setAll.
const estado = vi.hoisted(() => ({ chamadas: 0 }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _url: string,
    _chave: string,
    opts: { cookies: { setAll(l: { name: string; value: string; options?: object }[], h: Record<string, string>): void } },
  ) => ({
    auth: {
      getUser: async () => {
        estado.chamadas++;
        opts.cookies.setAll([{ name: "sb-x-auth-token", value: "novo-token", options: { path: "/" } }], {
          "Cache-Control": "private, no-cache, no-store",
        });
        return { data: { user: null }, error: null };
      },
    },
  }),
}));

import proxy, { config } from "../../src/proxy";

function req(cookie?: string) {
  return new NextRequest("https://danfy.test/pt/entrar", { headers: cookie ? { cookie } : {} });
}

describe("proxy", () => {
  beforeEach(() => {
    estado.chamadas = 0;
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("a requisição repassada adiante já carrega o cookie renovado, e a resposta o grava no navegador", async () => {
    const r = await proxy(req("sb-x-auth-token=velho-token; outro=1"));
    const adiante = r.headers.get("x-middleware-request-cookie") ?? "";
    expect(adiante).toContain("sb-x-auth-token=novo-token");
    expect(adiante).not.toContain("velho-token");
    expect(adiante).toContain("outro=1");
    expect(r.cookies.get("sb-x-auth-token")?.value).toBe("novo-token");
    expect(r.headers.get("cache-control")).toBe("private, no-cache, no-store");
  });

  it("visitante sem cookie de sessão não chama o Auth", async () => {
    const r = await proxy(req());
    expect(estado.chamadas).toBe(0);
    expect(r.cookies.get("sb-x-auth-token")).toBeUndefined();
  });

  it("sem configuração do Supabase não faz nada", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    await proxy(req("sb-x-auth-token=velho-token"));
    expect(estado.chamadas).toBe(0);
  });

  it("caminhos profundos de /app passam pelo proxy e levam o caminho original ao layout", async () => {
    const id = "123e4567-e89b-42d3-a456-426614174000";
    const caminho = `/pt/app/geracoes/${id}`;
    // o matcher do proxy cobre o caminho profundo (uuid não tem ponto)
    expect(new RegExp(`^${config.matcher[0]}$`).test(caminho)).toBe(true);
    const r = await proxy(new NextRequest(`https://danfy.test${caminho}?x=1`));
    expect(r.headers.get("x-middleware-request-x-danfy-caminho")).toBe(`${caminho}?x=1`);
  });
  it("CSP com nonce por requisição: no cabeçalho da resposta e repassado ao app (x-nonce + CSP da requisição)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
    const r1 = await proxy(req());
    const r2 = await proxy(req());
    const csp = r1.headers.get("content-security-policy") ?? "";
    const nonce = r1.headers.get("x-middleware-request-x-nonce") ?? "";
    expect(nonce).toMatch(/^[A-Za-z0-9+/=]{16,}$/);
    expect(csp).toContain(`'nonce-${nonce}'`);
    expect(csp).toContain("connect-src 'self' https://x.supabase.co");
    expect(r1.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
    expect(r2.headers.get("x-middleware-request-x-nonce")).not.toBe(nonce);
    expect(r1.headers.get("strict-transport-security")).toContain("max-age=63072000");
    expect(r1.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r1.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(r1.headers.get("permissions-policy")).toBe("camera=(), microphone=(), geolocation=()");
  });

  it("o host do Sentry entra no connect-src quando há DSN público", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://k@o1.ingest.sentry.io/2");
    const r = await proxy(req());
    expect(r.headers.get("content-security-policy")).toContain("https://o1.ingest.sentry.io");
  });
});
