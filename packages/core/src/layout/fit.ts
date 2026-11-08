import type { PDFFont } from "pdf-lib";
import { truncate } from "../format/text.js";

export const FONT_MIN = { conteudo: 7, rotulo: 6, titulo: 7, ident: 7, cabecalho: 9 } as const;

export const PT_PER_CM = 72 / 2.54;
/** Entrelinha (múltiplo do tamanho da fonte) usada no desenho e na medição. */
export const LINE_HEIGHT = 1.15;
/** Espaçamento interno das caixas de campo (cm). */
export const PAD = 0.05;
/** Altura (cm) de uma linha de texto de `pt` pontos. */
export const lineCm = (pt: number): number => (pt * LINE_HEIGHT) / PT_PER_CM;
const ELLIPSIS = "...";

export interface FitOptions {
  font: PDFFont;
  sizePt: number;
  widthCm: number;
  heightCm: number;
  lineHeight: number;
  maxChars?: number;
}

export interface FitResult {
  lines: string[];
  truncated: boolean;
}

/** Substitui por '?' os caracteres que a fonte não consegue codificar. */
export function sanitizeForFont(text: string, font: PDFFont): string {
  const set = new Set(font.getCharacterSet());
  let out = "";
  for (const ch of text) {
    if (ch === "\n" || ch === "\r" || ch === "\t") {
      out += ch;
      continue;
    }
    let good = set.has(ch.codePointAt(0)!);
    if (good) {
      try {
        font.widthOfTextAtSize(ch, 1);
      } catch {
        good = false;
      }
    }
    out += good ? ch : "?";
  }
  return out;
}

export function fitText(text: string, opts: FitOptions): FitResult {
  const { font, sizePt, widthCm, heightCm, lineHeight, maxChars } = opts;
  if (sizePt < 6) throw new Error("tamanho de fonte abaixo do mínimo da NT-008");

  const maxW = widthCm * PT_PER_CM;
  // + 1e-6: uma altura de exatamente n linhas (calculada em cm e arredondada) comporta n linhas.
  const maxLines = Math.max(1, Math.floor((heightCm * PT_PER_CM) / (sizePt * lineHeight) + 1e-6));

  const cache = new Map<string, number>();
  const w = (s: string): number => {
    let v = cache.get(s);
    if (v === undefined) {
      v = font.widthOfTextAtSize(s, sizePt);
      cache.set(s, v);
    }
    return v;
  };
  // Kerning/shaping inexistente em pdf-lib: largura da string = soma das larguras dos caracteres.
  const sw = (s: string): number => {
    let t = 0;
    for (const ch of s) t += w(ch);
    return t;
  };

  let src = text.replace(/\r\n?/g, "\n");
  let cut = false;
  if (maxChars !== undefined && src.length > maxChars) {
    src = truncate(src, maxChars);
    cut = true;
  }
  src = sanitizeForFont(src, font);

  const lines: string[] = [];
  for (const para of src.split("\n")) {
    const words = para.replace(/[ \t]+/g, " ").trim().split(" ").filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let cur = "";
    let curW = 0;
    const spaceW = w(" ");
    for (const word of words) {
      const ww = sw(word);
      if (cur && curW + spaceW + ww <= maxW) {
        cur += ` ${word}`;
        curW += spaceW + ww;
        continue;
      }
      if (cur) lines.push(cur);
      cur = "";
      curW = 0;
      if (ww <= maxW) {
        cur = word;
        curW = ww;
        continue;
      }
      for (const ch of word) {
        const cw = w(ch);
        if (cur && curW + cw > maxW) {
          lines.push(cur);
          cur = "";
          curW = 0;
        }
        cur += ch;
        curW += cw;
      }
    }
    lines.push(cur);
  }

  if (lines.length === 0 || (lines.length === 1 && lines[0] === "")) return { lines: [""], truncated: cut };
  if (lines.length <= maxLines) return { lines, truncated: cut };

  const visible = lines.slice(0, maxLines);
  let last = `${visible[maxLines - 1]!.trimEnd()}${ELLIPSIS}`;
  while (last.length > ELLIPSIS.length && sw(last) > maxW) {
    last = `${last.slice(0, -ELLIPSIS.length - 1).trimEnd()}${ELLIPSIS}`;
  }
  visible[maxLines - 1] = last;
  return { lines: visible, truncated: true };
}
