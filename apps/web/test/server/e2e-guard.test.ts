import { describe, expect, it } from "vitest";
import { garantirAmbienteNaoProducao } from "../../e2e/guard";

describe("guarda de produção dos testes E2E", () => {
  it("no CI, recusa quando as variáveis de produção estão ausentes (fail closed)", () => {
    expect(() => garantirAmbienteNaoProducao({ supabaseUrl: "https://devref.supabase.co", ci: true })).toThrow(
      /DANFY_PROD_DB_REF/,
    );
    expect(() =>
      garantirAmbienteNaoProducao({ supabaseUrl: "https://devref.supabase.co", ci: true, prodDbRef: "prodref" }),
    ).toThrow(/E2E_PROD_HOST/);
    expect(() =>
      garantirAmbienteNaoProducao({
        supabaseUrl: "https://devref.supabase.co",
        baseUrl: "https://dev.vercel.app",
        ci: true,
        prodDbRef: "prodref",
        prodHost: "danfy.com.br",
      }),
    ).not.toThrow();
  });
  it("aceita dev", () => {
    expect(() =>
      garantirAmbienteNaoProducao({
        supabaseUrl: "https://devref.supabase.co",
        baseUrl: "https://danfy-dev.vercel.app",
        prodDbRef: "prodref",
        prodHost: "danfy.com.br",
      }),
    ).not.toThrow();
  });
  it("recusa Supabase com a referência de produção", () => {
    expect(() =>
      garantirAmbienteNaoProducao({ supabaseUrl: "https://ProdRef.supabase.co", prodDbRef: "prodref" }),
    ).toThrow(/produção/);
  });
  it("recusa host de produção, inclusive em lista e com esquema", () => {
    expect(() =>
      garantirAmbienteNaoProducao({
        supabaseUrl: "https://devref.supabase.co",
        baseUrl: "https://www.danfy.com.br/pt",
        prodHost: "danfy.com.br, www.danfy.com.br",
      }),
    ).toThrow(/produção/);
    expect(() =>
      garantirAmbienteNaoProducao({ supabaseUrl: "x", baseUrl: "https://danfy.com.br", prodHost: "https://danfy.com.br" }),
    ).toThrow(/produção/);
  });
  it("sem variáveis de produção definidas, não bloqueia", () => {
    expect(() => garantirAmbienteNaoProducao({ supabaseUrl: "https://a.supabase.co", baseUrl: "http://localhost:3100" })).not.toThrow();
  });
});
