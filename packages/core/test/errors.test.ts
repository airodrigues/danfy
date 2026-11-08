import { describe, expect, it } from "vitest";
import { DanfyError, mensagem, type ErrorCode, type Locale } from "../src/errors.js";

const CODES: ErrorCode[] = [
  "NAO_AUTENTICADO", "ARQUIVO_GRANDE", "XML_MALFORMADO", "TIPO_NAO_SUPORTADO", "XSD_INVALIDO",
  "ASSINATURA_INVALIDA", "EVENTO_INVALIDO", "LIMITE_EXCEDIDO", "ERRO_RENDERIZACAO", "ERRO_INTERNO",
];

describe("errors", () => {
  it.each(CODES)("mensagem existe para %s nos dois idiomas", (c) => {
    expect(mensagem(c, "pt").length).toBeGreaterThan(0);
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
  it("message pt-BR e detalhes", () => {
    const e = new DanfyError("XML_MALFORMADO", { motivo: "DTD" });
    expect(e).toBeInstanceOf(Error);
    expect(e.message).toBe(mensagem("XML_MALFORMADO", "pt"));
    expect(e.detalhes).toEqual({ motivo: "DTD" });
    expect(e.cause).toBeUndefined();
    expect(new DanfyError("ERRO_INTERNO").detalhes).toEqual({});
  });
  it("cause de terceiros vira só { name } (mensagem, stack e propriedades descartadas)", () => {
    const externo = Object.assign(new TypeError("trecho <xNome>SEGREDO</xNome>"), { linha: "SEGREDO" });
    const e = new DanfyError("XML_MALFORMADO", { motivo: "PARSE" }, { cause: externo });
    expect(e.cause).toEqual({ name: "TypeError" });
    expect(JSON.stringify(e.cause)).not.toContain("SEGREDO");
    // name adulterado ou não-Error: nome genérico
    const nomeSujo = Object.assign(new Error("x"), { name: "SEGREDO <b>" });
    expect(new DanfyError("ERRO_INTERNO", {}, { cause: nomeSujo }).cause).toEqual({ name: "Error" });
    expect(new DanfyError("ERRO_INTERNO", {}, { cause: "SEGREDO" }).cause).toEqual({ name: "string" });
  });
  it("cause DanfyError é mantida (já é segura)", () => {
    const interno = new DanfyError("ARQUIVO_GRANDE", { bytes: 2, maxBytes: 1 });
    const e = new DanfyError("EVENTO_INVALIDO", { motivo: "MALFORMADO" }, { cause: interno });
    expect(e.cause).toBe(interno);
  });
  it("TIPO_NAO_SUPORTADO: mensagem pelo motivo (DPS, NFE55, genérica)", () => {
    expect(mensagem("TIPO_NAO_SUPORTADO", "pt", { motivo: "DPS" })).toBe(
      "Este arquivo é uma DPS; envie o XML da NFS-e autorizada.",
    );
    expect(mensagem("TIPO_NAO_SUPORTADO", "en", { motivo: "DPS" })).toBe(
      "This file is a DPS; please send the authorized NFS-e XML.",
    );
    expect(mensagem("TIPO_NAO_SUPORTADO", "pt", { motivo: "NFE55" })).toMatch(/NF-e modelo 55.*DANFE.*ainda não/);
    expect(mensagem("TIPO_NAO_SUPORTADO", "en", { motivo: "NFE55" })).toMatch(/NF-e model 55.*DANFE.*not supported yet/);
    for (const d of [undefined, {}, { motivo: "DESCONHECIDO" }]) {
      expect(mensagem("TIPO_NAO_SUPORTADO", "pt", d)).toBe("O arquivo não é uma NFS-e de Padrão Nacional.");
      expect(mensagem("TIPO_NAO_SUPORTADO", "en", d)).toBe("The file is not a national standard (Padrão Nacional) NFS-e.");
    }
    expect(mensagem("TIPO_NAO_SUPORTADO", "pt")).not.toMatch(/DPS|evento/);
    expect(new DanfyError("TIPO_NAO_SUPORTADO", { motivo: "DPS" }).message).toBe(
      "Este arquivo é uma DPS; envie o XML da NFS-e autorizada.",
    );
  });

  it("locale pt é equivalente ao tipo Locale e pt-BR não compila", () => {
    expect(mensagem("XML_MALFORMADO", "pt")).toBe(mensagem("XML_MALFORMADO", "pt" as Locale));
    // @ts-expect-error "pt-BR" deixou de ser um Locale válido
    mensagem("ERRO_INTERNO", "pt-BR");
  });
});
