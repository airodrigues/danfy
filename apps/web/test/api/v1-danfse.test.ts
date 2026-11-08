import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { handleApiDanfse } from "../../src/server/api/danfse";
import { RespostaJsonSchema } from "../../src/server/http/contract";
import * as s from "../../src/server/db/schema";
import { criarChave } from "../../src/server/identity/api-keys";
import { limparCacheSettings } from "../../src/server/settings";
import { criarDepsDeTeste, type DepsDeTeste } from "../helpers/deps";
import { enc, lerFixture } from "../helpers/fixtures";

let d: DepsDeTeste;
let chave: string;
const URL_API = "http://localhost/api/v1/danfse";

function multipart(xml: Uint8Array | string, nome = "nota.xml"): FormData {
  const fd = new FormData();
  fd.set("xml", new Blob([xml as BlobPart], { type: "application/xml" }), nome);
  return fd;
}

function req(corpo: BodyInit, headers: Record<string, string> = {}, auth: string | null = `Bearer ${chave}`): Request {
  const h = new Headers(headers);
  if (auth) h.set("Authorization", auth);
  return new Request(URL_API, { method: "POST", body: corpo, headers: h });
}

const DPS = `<?xml version="1.0" encoding="UTF-8"?><DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.00"><infDPS Id="DPS1"/></DPS>`;

beforeAll(async () => {
  d = await criarDepsDeTeste();
  chave = (await criarChave(d.db, { orgId: d.orgId, nome: "t", por: d.userId })).chave;
});
beforeEach(async () => {
  await d.banco.db.delete(s.renders);
  await d.banco.db.delete(s.usageMonthly);
  await d.banco.db.delete(s.apiKeyRate);
  limparCacheSettings();
});
afterAll(() => d.banco.fechar());

describe("POST /api/v1/danfse", () => {
  it("sem Authorization: 401 NAO_AUTENTICADO com X-Request-Id", async () => {
    const r = await handleApiDanfse(req(multipart("x"), {}, null), d);
    expect(r.status).toBe(401);
    expect((await r.json()).codigo).toBe("NAO_AUTENTICADO");
    expect(r.headers.get("x-request-id")).toMatch(/^req_/);
  });

  it("multipart: 200 PDF com cabeçalhos de cota", async () => {
    const r = await handleApiDanfse(req(multipart(lerFixture("anon-prod-1.xml"), "anon-prod-1.xml")), d);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    const bytes = new Uint8Array(await r.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(r.headers.get("content-disposition")).toMatch(/^attachment; filename="DANFSe-\d{50}\.pdf"$/);
    expect(r.headers.get("x-danfy-quota-limit")).toBe("100");
    expect(r.headers.get("x-danfy-quota-remaining")).toBe("99");
    expect(r.headers.get("x-request-id")).toBeTruthy();
    expect(r.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("Accept JSON + application/xml: corpo no RespostaJsonSchema", async () => {
    const r = await handleApiDanfse(
      req(lerFixture("anon-prod-1.xml") as BodyInit, { Accept: "application/json", "Content-Type": "application/xml" }),
      d,
    );
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("application/json");
    const j = RespostaJsonSchema.parse(await r.json());
    expect(Buffer.from(j.pdfBase64, "base64").subarray(0, 5).toString()).toBe("%PDF-");
    expect(j.pdfUrl).toBeTruthy();
    expect(j.chave).toMatch(/^\d{50}$/);
  });

  it("DPS: 422 TIPO_NAO_SUPORTADO; mensagem em inglês com Accept-Language: en", async () => {
    const r = await handleApiDanfse(req(enc(DPS) as BodyInit, { "Content-Type": "application/xml", "Accept-Language": "en" }), d);
    expect(r.status).toBe(422);
    const j = await r.json();
    expect(j.codigo).toBe("TIPO_NAO_SUPORTADO");
    expect(j.detalhes.motivo).toBe("DPS");
    expect(j.mensagem).toContain("This file is a DPS");
    expect(r.headers.get("x-request-id")).toBeTruthy();
  });

  it("org no limite: 429 com Retry-After e cota", async () => {
    await d.banco.db.update(s.organizations).set({ limiteMensalOverride: 1 });
    const ok = await handleApiDanfse(req(multipart(lerFixture("anon-prod-1.xml"))), d);
    expect(ok.status).toBe(200);
    const r = await handleApiDanfse(req(multipart(lerFixture("anon-prod-1.xml"))), d);
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(r.headers.get("x-danfy-quota-limit")).toBe("1");
    expect(r.headers.get("x-danfy-quota-remaining")).toBe("0");
    await d.banco.db.update(s.organizations).set({ limiteMensalOverride: null });
  });

  it("2 MB: 413 ARQUIVO_GRANDE", async () => {
    const r = await handleApiDanfse(req(new Uint8Array(2 * 1024 * 1024) as BodyInit, { "Content-Type": "application/xml" }), d);
    expect(r.status).toBe(413);
    expect((await r.json()).codigo).toBe("ARQUIVO_GRANDE");
  });

  it("sem CORS", async () => {
    const r = await handleApiDanfse(new Request(URL_API, { method: "OPTIONS" }), d);
    expect(r.status).toBe(405);
    expect(r.headers.get("access-control-allow-origin")).toBeNull();
  });
});
