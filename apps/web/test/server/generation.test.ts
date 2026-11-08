import { DanfyError, type RenderInput } from "@danfy/core";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as s from "../../src/server/db/schema";
import { gerarDanfse, type GerarDeps } from "../../src/server/generation";
import { caminhoPdf, type PdfStorage } from "../../src/server/storage";
import { limparCacheSettings } from "../../src/server/settings";
import { criarDepsDeTeste, type DepsDeTeste } from "../helpers/deps";
import { enc, lerFixture } from "../helpers/fixtures";

let d: DepsDeTeste;
let orgId: string;
const AGORA = new Date("2026-11-08T15:00:00Z");

async function erroDe(p: Promise<unknown>): Promise<DanfyError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(DanfyError);
    return e as DanfyError;
  }
  throw new Error("esperava rejeição");
}

async function limpar() {
  await d.banco.db.delete(s.renders);
  await d.banco.db.delete(s.usageMonthly);
  await d.banco.db.delete(s.anonUsage);
  d.storage.objetos.clear();
  await d.banco.db.update(s.organizations).set({ canhotoPadrao: false }).where(eq(s.organizations.id, orgId));
  limparCacheSettings();
}

const usoOrg = async () => (await d.banco.db.select().from(s.usageMonthly))[0]?.quantidade ?? 0;
const pedidoOrg = (xml: Uint8Array, extra: object = {}) => ({
  identidade: { canal: "web" as const, tipo: "usuario" as const, userId: d.userId, orgId },
  xml,
  requestId: "req-1",
  ...extra,
});

beforeAll(async () => {
  d = await criarDepsDeTeste(() => AGORA);
  orgId = d.orgId;
});
beforeEach(limpar);
afterAll(() => d.banco.fechar());

describe("gerarDanfse", () => {
  it("org: sucesso grava histórico, PDF no storage e conta o uso", async () => {
    const r = await gerarDanfse(d, pedidoOrg(lerFixture("anon-prod-1.xml")));
    expect(r.renderId).not.toBeNull();
    const rows = await d.banco.db.select().from(s.renders);
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row.status).toBe("sucesso");
    expect(row.numero).toBeTruthy();
    expect(row.valorLiquido).toBe(83628);
    expect(row.canal).toBe("web");
    expect(row.xmlSha256).toBe(r.resultado.xmlSha256);
    const esperado = AGORA.getTime() + 90 * 86_400_000;
    expect(row.expiraEm.getTime()).toBe(esperado);
    const caminho = caminhoPdf(orgId, r.renderId!, AGORA);
    expect(row.pdfPath).toBe(caminho);
    expect(d.storage.objetos.get(caminho)?.length).toBe(row.pdfBytes);
    expect(await usoOrg()).toBe(1);
    expect(r.cota.limite).toBe(100);
  });

  it("org: XML inválido grava erro, relança e devolve a cota", async () => {
    const e = await erroDe(gerarDanfse(d, pedidoOrg(enc("<a>"))));
    expect(e.codigo).toBe("XML_MALFORMADO");
    const rows = await d.banco.db.select().from(s.renders);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.status).toBe("erro");
    expect(rows[0]!.codigoErro).toBe("XML_MALFORMADO");
    expect(rows[0]!.pdfPath).toBeNull();
    expect(rows[0]!.xmlSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(await usoOrg()).toBe(0);
    expect(d.storage.objetos.size).toBe(0);
  });

  it("falha no put: ERRO_INTERNO, sem linha de sucesso, uso 0", async () => {
    const ruim: PdfStorage = { ...d.storage, put: () => Promise.reject(new Error("boom")) };
    const deps: GerarDeps = { ...d, storage: ruim };
    const e = await erroDe(gerarDanfse(deps, pedidoOrg(lerFixture("anon-prod-1.xml"))));
    expect(e.codigo).toBe("ERRO_INTERNO");
    const rows = await d.banco.db.select().from(s.renders);
    expect(rows.filter((r) => r.status === "sucesso")).toHaveLength(0);
    expect(await usoOrg()).toBe(0);
  });

  it("anônimo: nada em renders nem storage; conta em anon_usage", async () => {
    const r = await gerarDanfse(d, {
      identidade: { canal: "web", tipo: "anon", ipHash: "h".repeat(64) },
      xml: lerFixture("anon-prod-1.xml"),
      requestId: "req-2",
    });
    expect(r.renderId).toBeNull();
    expect(await d.banco.db.select().from(s.renders)).toHaveLength(0);
    expect(d.storage.objetos.size).toBe(0);
    const uso = await d.banco.db.select().from(s.anonUsage);
    expect(uso).toHaveLength(1);
    expect(uso[0]!.quantidade).toBe(1);
    expect(r.cota.limite).toBe(10);
  });

  it("canhoto omitido usa organizations.canhoto_padrao", async () => {
    await d.banco.db.update(s.organizations).set({ canhotoPadrao: true }).where(eq(s.organizations.id, orgId));
    const espiao = vi.fn((input: RenderInput) => d.render(input));
    await gerarDanfse({ ...d, render: espiao }, pedidoOrg(lerFixture("anon-prod-1.xml")));
    expect(espiao.mock.calls[0]![0].options?.canhoto).toBe(true);
    expect(espiao.mock.calls[0]![0].options?.maxBytes).toBe(1048576);
    await gerarDanfse({ ...d, render: espiao }, pedidoOrg(lerFixture("anon-prod-1.xml"), { canhoto: false }));
    expect(espiao.mock.calls[1]![0].options?.canhoto).toBe(false);
  });
});
