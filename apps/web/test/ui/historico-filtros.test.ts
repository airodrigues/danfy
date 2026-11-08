import { describe, expect, it } from "vitest";
import { dataValida, intervaloValido, timestampValido } from "../../src/server/renders/periodo";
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

  it("datas impossíveis ou intervalos fora da regra caem no padrão", () => {
    expect(lerFiltros({ de: "2026-02-31", ate: "2026-03-10" }).periodo).toBe("30d");
    expect(lerFiltros({ de: "2026-03-10", ate: "2026-03-01" }).periodo).toBe("30d");
    expect(lerFiltros({ de: "2024-01-01", ate: "2026-01-01" }).periodo).toBe("30d");
    expect(lerFiltros({ de: "2025-11-08", ate: "2026-11-08" }).periodo).toEqual({ de: "2025-11-08", ate: "2026-11-08" });
  });

  it("validadores de calendário e de timestamp", () => {
    expect(dataValida("2024-02-29")).toBe(true);
    expect(dataValida("2026-02-29")).toBe(false);
    expect(intervaloValido("2026-01-01", "2026-01-01")).toBe(true);
    expect(timestampValido("2026-11-08 15:00:00.123456+00")).toBe(true);
    expect(timestampValido("2026-13-45 99:99:99")).toBe(false);
  });
});
