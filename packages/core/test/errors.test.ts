import { describe, expect, it } from "vitest";
import { DanfyError, mensagem, type ErrorCode } from "../src/errors.js";

const CODES: ErrorCode[] = [
  "NAO_AUTENTICADO", "ARQUIVO_GRANDE", "XML_MALFORMADO", "TIPO_NAO_SUPORTADO", "XSD_INVALIDO",
  "ASSINATURA_INVALIDA", "EVENTO_INVALIDO", "LIMITE_EXCEDIDO", "ERRO_RENDERIZACAO", "ERRO_INTERNO",
];

describe("errors", () => {
  it.each(CODES)("mensagem existe para %s nos dois idiomas", (c) => {
    expect(mensagem(c, "pt-BR").length).toBeGreaterThan(0);
    expect(mensagem(c, "en").length).toBeGreaterThan(0);
  });
  it("httpStatus", () => {
    expect(new DanfyError("ASSINATURA_INVALIDA").httpStatus).toBe(422);
    expect(new DanfyError("NAO_AUTENTICADO").httpStatus).toBe(401);
    expect(new DanfyError("ARQUIVO_GRANDE").httpStatus).toBe(413);
    expect(new DanfyError("LIMITE_EXCEDIDO").httpStatus).toBe(429);
    expect(new DanfyError("ERRO_INTERNO").httpStatus).toBe(500);
    expect(new DanfyError("ERRO_RENDERIZACAO").httpStatus).toBe(500);
  });
  it("message pt-BR, detalhes e cause", () => {
    const cause = new Error("x");
    const e = new DanfyError("XML_MALFORMADO", { motivo: "DTD" }, { cause });
    expect(e).toBeInstanceOf(Error);
    expect(e.message).toBe(mensagem("XML_MALFORMADO", "pt-BR"));
    expect(e.detalhes).toEqual({ motivo: "DTD" });
    expect(e.cause).toBe(cause);
    expect(new DanfyError("ERRO_INTERNO").detalhes).toEqual({});
  });
});
