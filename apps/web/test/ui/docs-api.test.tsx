// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import pt from "../../messages/pt.json";
import { TabelaErros } from "../../src/app/[locale]/(public)/docs/api/TabelaErros";
import { CODIGOS_ERRO, montarLinhasErros } from "../../src/app/[locale]/(public)/docs/api/dados";
import { montarExemplos } from "../../src/app/[locale]/(public)/docs/api/exemplos";

afterEach(cleanup);

const STATUS: Record<string, number> = {
  NAO_AUTENTICADO: 401,
  ARQUIVO_GRANDE: 413,
  XML_MALFORMADO: 422,
  TIPO_NAO_SUPORTADO: 422,
  XSD_INVALIDO: 422,
  ASSINATURA_INVALIDA: 422,
  EVENTO_INVALIDO: 422,
  LIMITE_EXCEDIDO: 429,
  ERRO_RENDERIZACAO: 500,
  ERRO_INTERNO: 500,
};

describe("docs da API: tabela de erros", () => {
  it("lista os 10 códigos com o HTTP do core", () => {
    expect(CODIGOS_ERRO).toHaveLength(10);
    for (const { codigo, status } of CODIGOS_ERRO) expect(status).toBe(STATUS[codigo]);
  });

  for (const [nome, msgs] of [["pt", pt], ["en", en]] as const) {
    it(`renderiza as 10 linhas em ${nome} com as mesmas dicas da home (messages.erros)`, () => {
      const linhas = montarLinhasErros(msgs.erros, msgs.Docs.erroQuando);
      render(<TabelaErros linhas={linhas} colunas={msgs.Docs.colunas} />);
      const corpo = screen.getAllByRole("row").slice(1);
      expect(corpo).toHaveLength(10);
      for (const { codigo, status } of CODIGOS_ERRO) {
        const linha = corpo.find((r) => within(r).queryByText(codigo))!;
        expect(linha).toBeTruthy();
        expect(within(linha).getByText(String(status))).toBeTruthy();
        const dica = (msgs.erros as Record<string, { dica: string }>)[codigo]!.dica;
        expect(within(linha).getByText(dica)).toBeTruthy();
      }
    });
  }
});

describe("docs da API: exemplos", () => {
  const ex = montarExemplos("https://exemplo.test");

  it("tem curl, Node, Python e C# para multipart e para JSON, com Authorization: Bearer", () => {
    for (const modo of ["multipart", "json"] as const) {
      expect(Object.keys(ex[modo]).sort()).toEqual(["csharp", "curl", "node", "python"]);
      for (const lang of ["curl", "node", "python", "csharp"] as const) {
        const codigo = ex[modo][lang];
        expect(codigo).toMatch(/Authorization\W+Bearer dfy_live_/);
        expect(codigo).toContain("https://exemplo.test/api/v1/danfse");
      }
    }
  });

  it("o modo JSON pede Accept: application/json e envia application/xml", () => {
    for (const codigo of Object.values(ex.json)) {
      expect(codigo).toContain("application/json");
      expect(codigo).toContain("application/xml");
    }
  });

  it("o multipart usa o campo xml", () => {
    expect(ex.multipart.curl).toContain('-F "xml=@nota.xml"');
    expect(ex.multipart.python).toContain('"xml"');
  });
});
