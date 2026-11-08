import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "../../src/server/db/schema";
import { gerarDanfse } from "../../src/server/generation";
import { limparCacheSettings } from "../../src/server/settings";
import { criarDepsDeTeste, type DepsDeTeste } from "../helpers/deps";
import { enc, lerFixtureTexto } from "../helpers/fixtures";

const ISCA = "ISCA-XML-7f3a";
let d: DepsDeTeste;
let orgId: string;
let saida: string[];

function xmlComIsca(): string {
  const xml = lerFixtureTexto("anon-prod-1.xml");
  const alvo = /<xDescServ>/;
  expect(xml).toMatch(alvo);
  return xml.replace(alvo, `<xDescServ>${ISCA} `);
}

/** Texto de todas as tabelas públicas (bigint-safe) + chaves do storage + saída do console. */
async function varredura(): Promise<string> {
  const partes: string[] = [];
  for (const valor of Object.values(schema)) {
    if (!is(valor, PgTable)) continue;
    const nome = getTableName(valor);
    const rows = await d.banco.db.select().from(valor);
    partes.push(
      `${nome}:` + JSON.stringify(rows, (_k, v: unknown) => (typeof v === "bigint" ? v.toString() : v)),
    );
  }
  partes.push("storage:" + [...d.storage.objetos.keys()].join("\n"));
  partes.push("console:" + saida.join("\n"));
  return partes.join("\n");
}

beforeAll(async () => {
  d = await criarDepsDeTeste();
  orgId = d.orgId;
});
beforeEach(() => {
  limparCacheSettings();
  saida = [];
  const captura = (...a: unknown[]) => void saida.push(a.map(String).join(" "));
  vi.spyOn(console, "log").mockImplementation(captura);
  vi.spyOn(console, "error").mockImplementation(captura);
  vi.spyOn(console, "warn").mockImplementation(captura);
  vi.spyOn(console, "info").mockImplementation(captura);
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => d.banco.fechar());

const org = (xml: Uint8Array) => ({
  identidade: { canal: "web" as const, tipo: "usuario" as const, userId: d.userId, orgId },
  xml,
  requestId: "req-privacidade",
});

describe("prova de privacidade", () => {
  it("o marcador existe no XML enviado (sanidade)", () => {
    expect(xmlComIsca()).toContain(ISCA);
  });

  it("sucesso (org e anônimo): o marcador não aparece em log, banco nem storage", async () => {
    await gerarDanfse(d, org(enc(xmlComIsca())));
    await gerarDanfse(d, {
      identidade: { canal: "web", tipo: "anon", ipHash: "a".repeat(64) },
      xml: enc(xmlComIsca()),
      requestId: "req-anon",
    });
    expect(d.storage.objetos.size).toBe(1);
    const tudo = await varredura();
    expect(tudo).toContain("renders:"); // a varredura de fato leu as tabelas
    expect(saida.length).toBeGreaterThan(0);
    expect(tudo).not.toContain(ISCA);
  });

  it("erro (org e anônimo): o marcador não aparece em log, banco nem storage", async () => {
    // Corrompe a cópia: remove o fechamento da raiz, mantendo o marcador no texto.
    const quebrado = xmlComIsca().replace("</NFSe>", "");
    expect(quebrado).toContain(ISCA);
    await expect(gerarDanfse(d, org(enc(quebrado)))).rejects.toMatchObject({ name: "DanfyError" });
    await expect(
      gerarDanfse(d, {
        identidade: { canal: "web", tipo: "anon", ipHash: "b".repeat(64) },
        xml: enc(quebrado),
        requestId: "req-anon-erro",
      }),
    ).rejects.toMatchObject({ name: "DanfyError" });
    const tudo = await varredura();
    expect(saida.length).toBeGreaterThan(0);
    expect(tudo).not.toContain(ISCA);
  });
});
