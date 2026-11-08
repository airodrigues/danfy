import { validate } from "@readme/openapi-parser";
import { describe, expect, it } from "vitest";
import { gerarOpenApi } from "../../src/server/http/openapi";
import { gerarColecaoPostman } from "../../src/server/http/postman";

const CODIGOS = [
  "NAO_AUTENTICADO", "ARQUIVO_GRANDE", "XML_MALFORMADO", "TIPO_NAO_SUPORTADO", "XSD_INVALIDO",
  "ASSINATURA_INVALIDA", "EVENTO_INVALIDO", "LIMITE_EXCEDIDO", "ERRO_RENDERIZACAO", "ERRO_INTERNO",
];

describe("contrato", () => {
  it("OpenAPI 3.1 válido", async () => {
    const doc = gerarOpenApi();
    expect(doc.openapi).toMatch(/^3\.1/);
    const r = await validate(structuredClone(doc) as never);
    expect(r.valid, JSON.stringify((r as { errors?: unknown }).errors)).toBe(true);
    expect(doc.components?.securitySchemes?.["bearerAuth"]).toMatchObject({ type: "http", scheme: "bearer" });
  });

  it("contém os 10 códigos de erro", () => {
    const texto = JSON.stringify(gerarOpenApi());
    for (const c of CODIGOS) expect(texto, c).toContain(c);
  });

  it("coleção Postman v2.1", () => {
    const col = gerarColecaoPostman(gerarOpenApi()) as {
      info: { schema: string };
      variable: { key: string }[];
      item: { name: string; request: { header: { key: string; value: string }[] } }[];
    };
    expect(col.info.schema).toContain("v2.1.0");
    expect(col.variable.map((v) => v.key)).toEqual(expect.arrayContaining(["baseUrl", "apiKey"]));
    expect(col.item.map((i) => i.name)).toEqual(["PDF (multipart)", "JSON (application/xml)"]);
    for (const i of col.item) {
      expect(i.request.header).toContainEqual({ key: "Authorization", value: "Bearer {{apiKey}}", type: "text" });
    }
  });
});
