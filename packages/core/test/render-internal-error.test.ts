import { inspect } from "node:util";
import { beforeEach, describe, expect, it, vi } from "vitest";

const modo = vi.hoisted(() => ({ erro: undefined as unknown }));
vi.mock("../src/detect.js", () => ({
  detectDocument: () => {
    throw modo.erro;
  },
}));

import { renderSemAssinatura } from "../src/testing.js";
import { DanfyError } from "../src/errors.js";
import { buildNfseXml } from "./helpers/nfse-builder.js";

async function falha(): Promise<DanfyError> {
  try {
    await renderSemAssinatura({ xml: buildNfseXml() });
  } catch (e) {
    return e as DanfyError;
  }
  throw new Error("esperava falha");
}

describe("render: erros inesperados antes do mapeamento", () => {
  beforeEach(() => {
    modo.erro = undefined;
  });
  it("erro comum vira ERRO_INTERNO, com cause só { name } e sem texto original", async () => {
    const original = new Error("vazou <xml>segredo</xml>");
    modo.erro = original;
    const e = await falha();
    expect(e).toBeInstanceOf(DanfyError);
    expect(e.codigo).toBe("ERRO_INTERNO");
    expect(e.cause).toEqual({ name: "Error" });
    expect(e.message).not.toContain("segredo");
    expect(inspect(e, { depth: 10 })).not.toContain("segredo");
  });
  it("DanfyError passa intacto", async () => {
    const original = new DanfyError("TIPO_NAO_SUPORTADO", { motivo: "DPS" });
    modo.erro = original;
    expect(await falha()).toBe(original);
  });
});
