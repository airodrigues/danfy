import { describe, expect, it } from "vitest";
import { lerFiltros, paraQuery, temFiltros } from "../../src/app/[locale]/(app)/app/_historico/filtros-url";

describe("filtros do histórico na URL", () => {
  it("padrão: 30 dias, sem filtros", () => {
    const f = lerFiltros({});
    expect(f).toEqual({ periodo: "30d" });
    expect(temFiltros(f)).toBe(false);
    expect(paraQuery(f)).toEqual({});
  });

  it("lê período, status, canal, busca e cursor; ignora valores desconhecidos", () => {
    expect(lerFiltros({ periodo: "7d", status: "erro", canal: "api", q: " 123 ", cursor: "abc" })).toEqual({
      periodo: "7d",
      status: "erro",
      canal: "api",
      q: "123",
      cursor: "abc",
    });
    expect(lerFiltros({ periodo: "1000d", status: "x", canal: ["web", "api"] })).toEqual({
      periodo: "30d",
      canal: "web",
    });
  });

  it("intervalo explícito só vale com datas AAAA-MM-DD", () => {
    expect(lerFiltros({ de: "2026-01-01", ate: "2026-01-31" }).periodo).toEqual({ de: "2026-01-01", ate: "2026-01-31" });
    expect(lerFiltros({ de: "ontem", ate: "2026-01-31" }).periodo).toBe("30d");
  });

  it("ida e volta pela query omite o padrão e o cursor (a menos que pedido)", () => {
    const f = lerFiltros({ periodo: "90d", status: "sucesso", q: "12.345.678/0001-90", cursor: "c" });
    expect(paraQuery(f)).toEqual({ periodo: "90d", status: "sucesso", q: "12.345.678/0001-90" });
    expect(paraQuery(f, true)["cursor"]).toBe("c");
    expect(lerFiltros(paraQuery(f))).toEqual({ periodo: "90d", status: "sucesso", q: "12.345.678/0001-90" });
    expect(temFiltros(f)).toBe(true);
  });
});
