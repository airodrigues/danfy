import { type PDFFont, type PDFPage, type RGB, rgb } from "pdf-lib";
import { fitText, sanitizeForFont } from "../layout/fit.js";

// Utilitários de desenho compartilhados. Medidas de layout em cm a partir do canto superior esquerdo do
// papel (item 2.4.5 da NT-008); o pdf-lib usa pontos com origem no canto inferior esquerdo.

export const PAGE_W_PT = 595.28;
export const PAGE_H_PT = 841.89;
export const PT_PER_CM = 72 / 2.54;
export const AREA = { x: 0.3, y: 0.3, w: 20.4 } as const;

export const PRETO = rgb(0, 0, 0);
export const CINZA_5 = rgb(0.95, 0.95, 0.95);
export const VERMELHO = rgb(1, 0, 0);
export const CINZA_MARCA = rgb(0.65, 0.65, 0.65);

/** Espaçamento interno das caixas de campo (cm). */
export const PAD = 0.05;
export const LINE_HEIGHT = 1.15;

export const cm2pt = (cm: number): number => cm * PT_PER_CM;
/** y (cm, a partir do topo) → y do pdf-lib (pt, a partir da base). */
export const yPdf = (yCm: number): number => PAGE_H_PT - cm2pt(yCm);

export interface DrawCtx {
  page: PDFPage;
  regular: PDFFont;
  bold: PDFFont;
}

export function fillRect(ctx: DrawCtx, x: number, y: number, w: number, h: number, color: RGB): void {
  ctx.page.drawRectangle({ x: cm2pt(x), y: yPdf(y + h), width: cm2pt(w), height: cm2pt(h), color });
}

export function hLine(ctx: DrawCtx, x: number, y: number, w: number, thickness: number): void {
  ctx.page.drawLine({
    start: { x: cm2pt(x), y: yPdf(y) },
    end: { x: cm2pt(x + w), y: yPdf(y) },
    thickness,
    color: PRETO,
  });
}

/** Distância (pt) do topo da linha até a linha de base. */
export const ascentPt = (font: PDFFont, sizePt: number): number => font.heightAtSize(sizePt, { descender: false });

export type Align = "left" | "center";

export interface TextBox {
  x: number;
  /** topo da primeira linha (cm). */
  top: number;
  w: number;
}

/** Desenha linhas já ajustadas a partir de `top`, uma a cada sizePt × lineHeight. */
export function drawLines(
  ctx: DrawCtx,
  lines: string[],
  box: TextBox,
  font: PDFFont,
  sizePt: number,
  opts: { align?: Align; lineHeight?: number; color?: RGB } = {},
): void {
  const lh = sizePt * (opts.lineHeight ?? LINE_HEIGHT);
  const asc = ascentPt(font, sizePt);
  lines.forEach((line, i) => {
    if (!line) return;
    const width = font.widthOfTextAtSize(line, sizePt);
    const x0 = cm2pt(box.x);
    const x = opts.align === "center" ? x0 + (cm2pt(box.w) - width) / 2 : x0;
    ctx.page.drawText(line, {
      x,
      y: yPdf(box.top) - i * lh - asc,
      size: sizePt,
      font,
      color: opts.color ?? PRETO,
    });
  });
}

/** Ajusta (fitText) e desenha um texto numa caixa; devolve o número de linhas desenhadas. */
export function drawFitted(
  ctx: DrawCtx,
  text: string,
  box: TextBox & { h: number },
  font: PDFFont,
  sizePt: number,
  opts: { wrap?: boolean; maxChars?: number; align?: Align; lineHeight?: number; color?: RGB } = {},
): number {
  const lineHeight = opts.lineHeight ?? LINE_HEIGHT;
  const oneLine = (sizePt * lineHeight) / PT_PER_CM;
  const fit = fitText(sanitizeForFont(text, font), {
    font,
    sizePt,
    widthCm: box.w,
    heightCm: opts.wrap ? Math.max(box.h, oneLine) : oneLine,
    lineHeight,
    ...(opts.maxChars !== undefined ? { maxChars: opts.maxChars } : {}),
  });
  const lines = opts.wrap ? fit.lines : fit.lines.slice(0, 1);
  drawLines(ctx, lines, box, font, sizePt, { ...opts, lineHeight });
  return lines.length;
}
