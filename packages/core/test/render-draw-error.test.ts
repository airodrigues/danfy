import { describe, expect, it, vi } from "vitest";

vi.mock("../src/pdf/draw.js", () => ({
  drawDanfse: async () => {
    throw new Error("falha forçada com <segredo>conteudo-xml</segredo>");
  },
}));

import { renderSemAssinatura } from "../src/testing.js";
import { DanfyError } from "../src/errors.js";
import { buildNfseXml } from "./helpers/nfse-builder.js";

describe("render com falha no desenho", () => {
  it("vira ERRO_RENDERIZACAO sem o XML na mensagem, com cause", async () => {
    let capturado: unknown;
    try {
      await renderSemAssinatura({ xml: buildNfseXml() });
    } catch (e) {
      capturado = e;
    }
    expect(capturado).toBeInstanceOf(DanfyError);
    const err = capturado as DanfyError;
    expect(err.codigo).toBe("ERRO_RENDERIZACAO");
    expect(err.message).not.toContain("<");
    expect(JSON.stringify(err.detalhes)).not.toContain("conteudo-xml");
    expect(err.cause).toBeInstanceOf(Error);
  });
});
