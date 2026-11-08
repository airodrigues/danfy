import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "../..");

describe("obterSiteUrl", () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
    vi.resetModules();
  });
  async function site(env: Record<string, string | undefined>) {
    for (const k of ["NEXT_PUBLIC_SITE_URL", "VERCEL_URL"]) delete process.env[k];
    for (const [k, v] of Object.entries(env)) if (v !== undefined) (process.env as Record<string, string>)[k] = v;
    const { obterSiteUrl } = await import("../../src/server/deps");
    return obterSiteUrl();
  }
  it("usa NEXT_PUBLIC_SITE_URL sem barra final", async () => {
    expect(await site({ NEXT_PUBLIC_SITE_URL: "https://meu.site/", NODE_ENV: "production" })).toBe("https://meu.site");
  });
  it("cai para VERCEL_URL, depois localhost fora de produção", async () => {
    expect(await site({ VERCEL_URL: "x.vercel.app", NODE_ENV: "production" })).toBe("https://x.vercel.app");
    expect(await site({ NODE_ENV: "development" })).toBe("http://localhost:3000");
  });
  it("em produção sem nenhuma configuração lança (sem domínio embutido)", async () => {
    await expect(site({ NODE_ENV: "production" })).rejects.toThrow(/NEXT_PUBLIC_SITE_URL/);
  });
});

describe("deps.ts", () => {
  it("só referencia variáveis de ambiente listadas em .env.example", () => {
    const exemplo = new Set(
      readFileSync(join(raiz, ".env.example"), "utf8")
        .split(/\r?\n/)
        .map((l) => /^#?\s*([A-Z][A-Z0-9_]*)=/.exec(l)?.[1])
        .filter((n): n is string => !!n),
    );
    const fonte = readFileSync(join(raiz, "src/server/deps.ts"), "utf8");
    const usados = [...fonte.matchAll(/(?:exigir\(|process\.env\[)\s*"([A-Z][A-Z0-9_]*)"/g)].map((m) => m[1]!);
    expect(usados.length).toBeGreaterThan(0);
    for (const n of usados) expect(exemplo.has(n), n).toBe(true);
  });
});
