import { describe, expect, it } from "vitest";
import { DASH, fmtMoney, fmtPct, sumCents, toCents } from "../src/format/money.js";
import { fmtCep, fmtCnpj, fmtCpf, fmtDate, fmtDateTime, fmtDoc, truncate } from "../src/format/text.js";
import { loadXml } from "../src/xml/load.js";
import { q } from "../src/xml/query.js";

const NS = "http://www.sped.fazenda.gov.br/nfse";
const el = (inner: string) => q(loadXml(`<r xmlns="${NS}"><p>${inner}</p></r>`, { maxBytes: 10_000 }).documentElement, "p");

describe("dinheiro", () => {
  it("toCents", () => {
    expect(toCents("877.00")).toBe(87700n);
    expect(toCents("0.1")).toBe(10n);
    expect(toCents("21")).toBe(2100n);
    expect(toCents("-1.5")).toBe(-150n);
    expect(toCents("0.005")).toBe(1n);
    expect(toCents("0.004")).toBe(0n);
    expect(toCents("1.999")).toBe(200n);
    expect(toCents("-0.005")).toBe(-1n);
    expect(toCents(undefined)).toBeUndefined();
    expect(toCents("  ")).toBeUndefined();
    expect(() => toCents("1,5")).toThrow("valor monetário inválido");
    expect(() => toCents("abc")).toThrow("valor monetário inválido");
  });
  it("sumCents", () => {
    expect(sumCents(undefined, undefined)).toBeUndefined();
    expect(sumCents(1n, undefined, 2n)).toBe(3n);
    expect(fmtMoney(sumCents(toCents("0.10"), toCents("0.20")))).toBe("R$ 0,30");
  });
  it("fmtMoney", () => {
    expect(fmtMoney(123456n)).toBe("R$ 1.234,56");
    expect(fmtMoney(0n)).toBe("R$ 0,00");
    expect(fmtMoney(5n)).toBe("R$ 0,05");
    expect(fmtMoney(123456789n)).toBe("R$ 1.234.567,89");
    expect(fmtMoney(-100n)).toBe("-R$ 1,00");
    expect(fmtMoney(undefined)).toBe("-");
    expect(DASH).toBe("-");
    expect(fmtMoney(100n)).not.toMatch(/\u00a0/);
  });
  it("fmtPct", () => {
    expect(fmtPct("2.50")).toBe("2,50%");
    expect(fmtPct("0.1")).toBe("0,10%");
    expect(fmtPct("17.5000")).toBe("17,50%");
    expect(fmtPct("1.2345")).toBe("1,2345%");
    expect(fmtPct("1.23456")).toBe("1,2346%");
    expect(fmtPct("1.23454")).toBe("1,2345%");
    expect(fmtPct("5")).toBe("5,00%");
    expect(fmtPct("0.125")).toBe("0,125%");
    expect(fmtPct("9.99999")).toBe("10,00%");
    expect(fmtPct(undefined)).toBe("-");
    expect(fmtPct("")).toBe("-");
  });
});

describe("texto", () => {
  it("documentos", () => {
    expect(fmtCnpj("12345678000195")).toBe("12.345.678/0001-95");
    expect(fmtCnpj("123")).toBe("123");
    expect(fmtCpf("12345678901")).toBe("123.456.789-01");
    expect(fmtCpf("1234")).toBe("1234");
    expect(fmtCep("01310100")).toBe("01.310-100");
    expect(fmtCep("123")).toBe("123");
  });
  it("fmtDoc", () => {
    expect(fmtDoc(el("<CNPJ>12345678000195</CNPJ>"))).toBe("12.345.678/0001-95");
    expect(fmtDoc(el("<CPF>12345678901</CPF>"))).toBe("123.456.789-01");
    expect(fmtDoc(el("<NIF>AB123</NIF>"))).toBe("AB123");
    expect(fmtDoc(el("<cNaoNIF>1</cNaoNIF>"))).toBe("-");
    expect(fmtDoc(el(""))).toBe("-");
    expect(fmtDoc(null)).toBe("-");
  });
  it("datas", () => {
    expect(fmtDate("2026-10-23")).toBe("23/10/2026");
    expect(fmtDate("2026-10-23-03:00")).toBe("23/10/2026");
    expect(fmtDate(undefined)).toBe("-");
    expect(fmtDate("lixo")).toBe("lixo");
    expect(fmtDateTime("2026-10-23T14:47:17-03:00")).toBe("23/10/2026 14:47:17");
    expect(fmtDateTime(undefined)).toBe("-");
  });
  it("fmtDateTime independe do fuso", () => {
    const old = process.env.TZ;
    try {
      const out = ["UTC", "Asia/Tokyo"].map((tz) => {
        process.env.TZ = tz;
        return fmtDateTime("2026-10-23T14:47:17-03:00");
      });
      expect(out[0]).toBe("23/10/2026 14:47:17");
      expect(out[1]).toBe(out[0]);
    } finally {
      if (old === undefined) delete process.env.TZ; else process.env.TZ = old;
    }
  });
  it("truncate", () => {
    const t = truncate("a".repeat(80), 77);
    expect(t).toHaveLength(77);
    expect(t.endsWith("...")).toBe(true);
    expect(truncate("abc", 77)).toBe("abc");
    expect(truncate("a".repeat(77), 77)).toBe("a".repeat(77));
    expect(truncate("-", 1)).toBe("-");
  });
});
