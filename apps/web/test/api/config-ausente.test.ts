import { afterEach, describe, expect, it, vi } from "vitest";

const VARS = [
  "DATABASE_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "TURNSTILE_SECRET_KEY",
  "IP_HMAC_SECRET",
];

function semEnv() {
  for (const v of VARS) vi.stubEnv(v, "");
  vi.spyOn(console, "log").mockImplementation(() => {});
}

async function conferir(res: Response) {
  expect(res.status).toBe(500);
  expect(res.headers.get("X-Request-Id")).toBeTruthy();
  expect(res.headers.get("content-type")).toContain("application/json");
  const corpo = await res.json();
  expect(corpo.codigo).toBe("ERRO_INTERNO");
  expect(corpo.detalhes).toEqual({ motivo: "CONFIGURACAO" });
  expect(JSON.stringify(corpo)).not.toMatch(/DATABASE_URL|SECRET|SUPABASE/);
}

describe("rotas sem variáveis de ambiente", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("POST /api/web/danfse devolve 500 JSON com X-Request-Id", async () => {
    semEnv();
    const { POST } = await import("../../src/app/api/web/danfse/route");
    await conferir(await POST(new Request("http://x/api/web/danfse", { method: "POST" })));
  });

  it("POST /api/v1/danfse devolve 500 JSON com X-Request-Id", async () => {
    semEnv();
    const { POST } = await import("../../src/app/api/v1/danfse/route");
    await conferir(await POST(new Request("http://x/api/v1/danfse", { method: "POST" })));
  });

  it("GET /api/web/pdf/[id] devolve 500 JSON com X-Request-Id", async () => {
    semEnv();
    const { GET } = await import("../../src/app/api/web/pdf/[id]/route");
    await conferir(await GET(new Request("http://x/api/web/pdf/1"), { params: Promise.resolve({ id: "1" }) }));
  });
});
