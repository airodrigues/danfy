import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DanfyError } from "@danfy/core";
import * as s from "../../src/server/db/schema";
import { limparCacheSettings } from "../../src/server/settings";
import { handleWebDanfse } from "../../src/server/web/danfse";
import type { Sessao } from "../../src/server/identity/session";
import { criarDepsDeTeste, type DepsDeTeste } from "../helpers/deps";
import { lerFixture } from "../helpers/fixtures";

let d: DepsDeTeste;
const URL_WEB = "http://localhost/api/web/danfse";

function sessao(): Sessao {
  return { userId: d.userId, orgId: d.orgId, email: "gera@exemplo.com", isAdmin: false, aal: "aal1" };
}

function req(token: string | null, headers: Record<string, string> = {}): Request {
  const fd = new FormData();
  fd.set("xml", new Blob([lerFixture("anon-prod-1.xml") as BlobPart], { type: "application/xml" }), "n.xml");
  if (token) fd.set("cf-turnstile-response", token);
  return new Request(URL_WEB, { method: "POST", body: fd, headers });
}

const turnstileOk = async (token: string | undefined): Promise<void> => {
  if (token !== "ok") throw new DanfyError("NAO_AUTENTICADO", { motivo: "TURNSTILE" });
};

function deps(logado = false) {
  return {
    ...d,
    resolverSessao: async () => (logado ? sessao() : null),
    turnstile: turnstileOk,
    ipSecret: "segredo-de-teste",
  };
}

beforeAll(async () => {
  d = await criarDepsDeTeste();
});
beforeEach(async () => {
  await d.banco.db.delete(s.renders);
  await d.banco.db.delete(s.usageMonthly);
  await d.banco.db.delete(s.anonUsage);
  limparCacheSettings();
});
afterAll(() => d.banco.fechar());

describe("POST /api/web/danfse", () => {
  it("anônimo sem token: 401 NAO_AUTENTICADO/TURNSTILE", async () => {
    const r = await handleWebDanfse(req(null), deps());
    expect(r.status).toBe(401);
    const j = await r.json();
    expect(j.codigo).toBe("NAO_AUTENTICADO");
    expect(j.detalhes.motivo).toBe("TURNSTILE");
    expect(r.headers.get("x-request-id")).toBeTruthy();
  });

  it("anônimo com Turnstile ok: 200 PDF, render-id vazio, nada em renders", async () => {
    const r = await handleWebDanfse(req("ok", { "x-real-ip": "203.0.113.9" }), deps());
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("x-danfy-render-id")).toBe("");
    expect(r.headers.get("x-danfy-numero")).toBeTruthy();
    expect(r.headers.get("x-danfy-canal")).toBe("anonimo");
    expect(r.headers.get("x-danfy-tp-amb")).toBeTruthy();
    expect(r.headers.get("x-danfy-situacao")).toBe("normal");
    expect(r.headers.get("x-danfy-quota-limit")).toBe("10");
    expect(r.headers.get("x-danfy-quota-remaining")).toBe("9");
    expect(r.headers.get("access-control-allow-origin")).toBeNull();
    expect(new TextDecoder().decode((await r.arrayBuffer()).slice(0, 5))).toBe("%PDF-");
    expect(await d.banco.db.select().from(s.renders)).toHaveLength(0);
  });

  it("sem IP determinável o anônimo ainda passa (balde 'desconhecido')", async () => {
    const r = await handleWebDanfse(req("ok"), deps());
    expect(r.status).toBe(200);
  });

  it("logado: 200, render-id = linha criada, número correto, sem exigir Turnstile", async () => {
    const r = await handleWebDanfse(req(null), deps(true));
    expect(r.status).toBe(200);
    const linhas = await d.banco.db.select().from(s.renders);
    expect(linhas).toHaveLength(1);
    expect(r.headers.get("x-danfy-render-id")).toBe(linhas[0]!.id);
    expect(r.headers.get("x-danfy-numero")).toBe(encodeURIComponent(linhas[0]!.numero ?? ""));
    expect(r.headers.get("x-danfy-canal")).toBe("web");
    expect(r.headers.get("x-danfy-prestador")).toBe(encodeURIComponent(linhas[0]!.prestadorNome ?? ""));
    expect(r.headers.get("x-danfy-valor-centavos")).toBe(String(linhas[0]!.valorLiquido ?? ""));
    expect(r.headers.get("x-danfy-quota-limit")).toBe("100");
  });

  it("11ª geração anônima do mesmo IP: 429 com Retry-After", async () => {
    const h = { "x-forwarded-for": "198.51.100.7" };
    for (let i = 0; i < 10; i++) expect((await handleWebDanfse(req("ok", h), deps())).status).toBe(200);
    const r = await handleWebDanfse(req("ok", h), deps());
    expect(r.status).toBe(429);
    expect((await r.json()).codigo).toBe("LIMITE_EXCEDIDO");
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("mensagem em inglês com x-danfy-locale: en", async () => {
    const r = await handleWebDanfse(req(null, { "x-danfy-locale": "en" }), deps());
    expect(r.status).toBe(401);
    expect((await r.json()).mensagem).toMatch(/[a-z]/i);
  });
});
