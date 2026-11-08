import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont } from "pdf-lib";
import { beforeAll, describe, expect, it } from "vitest";
import { FONT_MIN, fitText, sanitizeForFont } from "../src/layout/fit.js";
import { ARIMO_REGULAR } from "../src/reference/assets.js";

const CM = 72 / 2.54;
let font: PDFFont;
beforeAll(async () => {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  font = await doc.embedFont(ARIMO_REGULAR, { subset: true });
});
const o = (w: number, h: number, sizePt = 7) => ({ font, sizePt, widthCm: w, heightCm: h, lineHeight: 1.15 });

describe("fitText", () => {
  it("texto curto → 1 linha", () => {
    expect(fitText("Olá mundo", o(10, 1))).toEqual({ lines: ["Olá mundo"], truncated: false });
  });
  it("vazio → ['']", () => {
    expect(fitText("", o(10, 1))).toEqual({ lines: [""], truncated: false });
  });
  it("1300 chars em 20,40 x 0,63 cm → truncado com ...", () => {
    const t = "palavra ".repeat(163).trim();
    const r = fitText(t, o(20.4, 0.63));
    expect(r.truncated).toBe(true);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[1]!.endsWith("...")).toBe(true);
    expect(font.widthOfTextAtSize(r.lines[1]!, 7)).toBeLessThanOrEqual(20.4 * CM);
  });
  it("URL de 300 chars quebrada por caractere", () => {
    const url = `https://exemplo.com/${"a1B2c3".repeat(47)}`;
    const r = fitText(url, o(5, 10));
    expect(r.lines.length).toBeGreaterThan(1);
    for (const l of r.lines) expect(font.widthOfTextAtSize(l, 7)).toBeLessThanOrEqual(5 * CM);
    expect(r.lines.join("")).toBe(url);
    expect(r.truncated).toBe(false);
  });
  it("respeita \n e \r\n", () => {
    expect(fitText("a\nb", o(10, 2)).lines).toEqual(["a", "b"]);
    expect(fitText("a\r\nb", o(10, 2)).lines).toEqual(["a", "b"]);
  });
  it("colapsa espaços", () => {
    expect(fitText("a   b\t c  ", o(10, 1)).lines).toEqual(["a b c"]);
  });
  it("quebra por palavra", () => {
    const r = fitText("aaaa bbbb cccc dddd eeee ffff", o(1.2, 10));
    expect(r.lines.length).toBeGreaterThan(1);
    expect(r.lines.join(" ")).toBe("aaaa bbbb cccc dddd eeee ffff");
  });
  it("maxChars", () => {
    const r = fitText("x".repeat(100), { ...o(50, 5), maxChars: 20 });
    expect(r.lines.join("").length).toBe(20);
    expect(r.lines.join("").endsWith("...")).toBe(true);
  });
  it("altura menor que uma linha ainda mostra 1 linha", () => {
    expect(fitText("a\nb", o(10, 0.01)).lines).toHaveLength(1);
    expect(fitText("a\nb", o(10, 0.01)).truncated).toBe(true);
  });
  it("emoji e CJK viram ?", () => {
    const r = fitText("a😀b漢c", o(10, 1));
    expect(r.lines).toEqual(["a?b?c"]);
    expect(sanitizeForFont("😀", font)).toBe("?");
  });
  it("sizePt < 6 lança", () => {
    expect(() => fitText("a", o(10, 1, 5.9))).toThrow("tamanho de fonte abaixo do mínimo da NT-008");
  });
  it("maxChars sinaliza truncated mesmo sem overflow de altura", () => {
    expect(fitText("x".repeat(100), { ...o(50, 5), maxChars: 20 }).truncated).toBe(true);
    expect(fitText("x".repeat(10), { ...o(50, 5), maxChars: 20 }).truncated).toBe(false);
  });
  it("caixa minúscula termina: 1 caractere por linha; '...' pode exceder a largura", () => {
    const r = fitText("abcdef", o(0.01, 10));
    expect(r.lines).toEqual(["a", "b", "c", "d", "e", "f"]);
    const t = fitText("abcdef", o(0.01, 0.1));
    expect(t.truncated).toBe(true);
    expect(t.lines).toEqual(["..."]);
  });
  it("2000 chars com overflow é rápido", () => {
    const t0 = Date.now();
    const r = fitText("lorem ipsum dolor ".repeat(111), o(3, 1));
    expect(r.truncated).toBe(true);
    expect(Date.now() - t0).toBeLessThan(2000);
  });
  it("FONT_MIN", () => {
    expect(FONT_MIN).toEqual({ conteudo: 7, rotulo: 6, titulo: 7, ident: 7, cabecalho: 9 });
  });
});
