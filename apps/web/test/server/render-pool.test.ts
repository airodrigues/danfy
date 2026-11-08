import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { DanfyError } from "@danfy/core";
import { createRenderPool, type RenderPool } from "../../src/server/render/pool";

const urlTeste = new URL("../helpers/worker-teste.ts", import.meta.url);
const urlLento = new URL("../helpers/worker-lento.ts", import.meta.url);
const xml = readFileSync(
  new URL("../../../../packages/core/test/fixtures/anon/anon-prod-1.xml", import.meta.url),
  "utf8",
);

const pools: RenderPool[] = [];
function novo(opts: Parameters<typeof createRenderPool>[0]): RenderPool {
  // Folga no corte padrão: a partida do worker (carrega TS e o core) passa de 10 s com a máquina carregada.
  const p = createRenderPool({ timeoutMs: 30_000, ...opts });
  pools.push(p);
  return p;
}
afterEach(async () => {
  await Promise.all(pools.splice(0).map((p) => p.encerrar()));
});

describe("pool de geração em worker", () => {
  it("gera o PDF, preserva bigint e o número do XML", async () => {
    const pool = novo({ workerUrl: urlTeste });
    const r = await pool.executar({ xml });
    expect(Buffer.from(r.pdf.subarray(0, 5)).toString("latin1")).toBe("%PDF-");
    const numero = /<nNFSe>(\d+)<\/nNFSe>/.exec(xml)?.[1];
    expect(numero).toBeDefined();
    expect(String(r.metadados.numero)).toBe(numero);
    expect(typeof r.metadados.valorLiquidoCentavos).toBe("bigint");
  });

  it("reconstrói DanfyError vindo do worker", async () => {
    const pool = novo({ workerUrl: urlTeste });
    const e = await pool.executar({ xml: "<a>" }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(DanfyError);
    expect((e as DanfyError).codigo).toBe("XML_MALFORMADO");
    expect((e as DanfyError).httpStatus).toBe(422);
  });

  it("estouro de tempo rejeita em menos de 1 s e o worker normal segue funcionando", async () => {
    const lento = novo({ workerUrl: urlLento, timeoutMs: 200 });
    const t0 = Date.now();
    const e = await lento.executar({ xml: "LENTO" }).catch((x: unknown) => x);
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(e).toBeInstanceOf(DanfyError);
    expect((e as DanfyError).codigo).toBe("ERRO_INTERNO");
    expect((e as DanfyError).detalhes).toMatchObject({ motivo: "TEMPO_ESGOTADO" });

    const normal = novo({ workerUrl: urlTeste });
    expect((await normal.executar({ xml })).pdf.length).toBeGreaterThan(100);
  });

  it("a mesma instância recria o worker depois do estouro", { timeout: 40_000 }, async () => {
    const pool = novo({ workerUrl: urlLento, timeoutMs: 5000 });
    const e = await pool.executar({ xml: "MUITO-LENTO" }).catch((x: unknown) => x);
    expect((e as DanfyError).detalhes).toMatchObject({ motivo: "TEMPO_ESGOTADO" });
    const r = await pool.executar({ xml });
    expect(r.pdf.length).toBeGreaterThan(100);
  });

  it("enfileira chamadas simultâneas", async () => {
    const pool = novo({ workerUrl: urlTeste });
    const [a, b] = await Promise.all([pool.executar({ xml }), pool.executar({ xml })]);
    expect(a.xmlSha256).toBe(b.xmlSha256);
  });

  describe("caminho no mesmo thread (padrão em produção)", () => {
    it("repassa DanfyError do motor (assinatura inválida das fixtures)", async () => {
      const pool = novo({});
      const e = await pool.executar({ xml }).catch((x: unknown) => x);
      expect(e).toBeInstanceOf(DanfyError);
      expect((e as DanfyError).codigo).toBe("ASSINATURA_INVALIDA");
    });

    it("perde a corrida contra o relógio com TEMPO_ESGOTADO", async () => {
      const pool = novo({ timeoutMs: 1 });
      const e = await pool.executar({ xml }).catch((x: unknown) => x);
      expect((e as DanfyError).codigo).toBe("ERRO_INTERNO");
      expect((e as DanfyError).detalhes).toMatchObject({ motivo: "TEMPO_ESGOTADO" });
    });
  });
});
