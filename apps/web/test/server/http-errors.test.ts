import { DanfyError } from "@danfy/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { respostaErro } from "../../src/server/http/errors";
import { ErroSchema, OpcoesGeracaoSchema } from "../../src/server/http/contract";
import { log } from "../../src/server/log";

afterEach(() => vi.restoreAllMocks());

describe("respostaErro", () => {
  it("LIMITE_EXCEDIDO em inglês com Retry-After", async () => {
    const r = respostaErro(new DanfyError("LIMITE_EXCEDIDO", { retryAfterSegundos: 120 }), {
      locale: "en",
      requestId: "req_x",
      cabecalhos: { "X-Danfy-Quota-Limit": "10" },
    });
    expect(r.status).toBe(429);
    expect(r.headers.get("Retry-After")).toBe("120");
    expect(r.headers.get("X-Request-Id")).toBe("req_x");
    expect(r.headers.get("X-Danfy-Quota-Limit")).toBe("10");
    const corpo = ErroSchema.parse(await r.json());
    expect(corpo.codigo).toBe("LIMITE_EXCEDIDO");
    expect(corpo.mensagem).toMatch(/limit|exceed|quota/i);
  });

  it("erro desconhecido vira 500 sem vazar a mensagem", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const r = respostaErro(new Error("<NFSe>segredo"), { locale: "pt", requestId: "req_y" });
    expect(r.status).toBe(500);
    const texto = await r.text();
    expect(JSON.parse(texto).codigo).toBe("ERRO_INTERNO");
    expect(JSON.parse(texto).detalhes).toEqual({});
    expect(texto).not.toContain("segredo");
    expect(JSON.stringify(spy.mock.calls)).not.toContain("segredo");
  });
});

describe("log", () => {
  it("uma linha JSON", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    log.info("geracao", { requestId: "r", canal: "api", duracaoMs: 3 });
    expect(spy).toHaveBeenCalledTimes(1);
    const o = JSON.parse(String(spy.mock.calls[0]?.[0]));
    expect(o).toMatchObject({ nivel: "info", evento: "geracao", requestId: "r", canal: "api", duracaoMs: 3 });
  });
  it("campos arbitrários não compilam", () => {
    // @ts-expect-error xml não é um campo permitido
    const _ = () => log.info("x", { xml: "<a/>" });
    void _;
  });
});

describe("OpcoesGeracaoSchema", () => {
  it("aceita strings true/false", () => {
    expect(OpcoesGeracaoSchema.parse({ canhoto: "false", situacao: "normal" })).toEqual({
      canhoto: false,
      situacao: "normal",
    });
    expect(OpcoesGeracaoSchema.safeParse({ situacao: "xpto" }).success).toBe(false);
  });
});
