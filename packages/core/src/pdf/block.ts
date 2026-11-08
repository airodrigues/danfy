import type { DanfseModel } from "../documents/danfse/model.js";
import { FONT_MIN, fitText, lineCm, sanitizeForFont } from "../layout/fit.js";
import type { PlacedBlock, PlacedField } from "../layout/flow.js";
import { linhasDescCodTrib, SERVICO_ROTULO_PT } from "../layout/servico.js";
import {
  AREA,
  ascentPt,
  CINZA_5,
  type DrawCtx,
  drawFitted,
  fillRect,
  LINE_HEIGHT,
  PAD,
  PT_PER_CM,
} from "./context.js";

// Blocos de dados do DANFSe: célula de título, campos (rótulo + valor) e blocos suprimidos (Notas 2–4).

const TITULO_PT = FONT_MIN.titulo; // 7pt Bold CAIXA ALTA
const ROTULO_PT = { ident: FONT_MIN.ident, campo: FONT_MIN.rotulo } as const; // 7pt / 6pt Bold
const VALOR_PT = FONT_MIN.conteudo; // 7pt
const SPECIAL = new Set(["logo", "titulo", "qr", "qrTexto"]);
/** Razão aproximada altura das maiúsculas / ascendente da Arimo (métricas da Liberation Sans/Arial). */
const CAP_RATIO = 0.77;


/** Célula do título: coluna 1 da 1ª linha; se o título tem linha própria (infoCompl), largura total. */
export function titleCell(block: PlacedBlock): { x: number; y: number; w: number; h: number } {
  const ys = [...new Set(block.fields.map((f) => f.y))].sort((a, b) => a - b);
  const end = block.y + block.h;
  const first = ys[0] ?? end;
  if (first > block.y + 1e-6) return { x: AREA.x, y: block.y, w: AREA.w, h: first - block.y };
  return { x: AREA.x, y: block.y, w: 5.09, h: (ys[1] ?? end) - block.y };
}

/** Fundos cinza 5%: célula de título e campos sombreados (tpEmit, vTotNF). */
export function drawBlockShading(ctx: DrawCtx, block: PlacedBlock, title: string | null): void {
  if (block.mode === "suprimido") return;
  if (title) {
    const c = titleCell(block);
    fillRect(ctx, c.x, c.y, c.w, c.h, CINZA_5);
  }
  for (const f of block.fields) if (f.shaded) fillRect(ctx, f.x, f.y, f.w, f.h, CINZA_5);
}

function drawTitle(ctx: DrawCtx, block: PlacedBlock, title: string): void {
  const c = titleCell(block);
  const inner = { x: c.x + PAD, w: c.w - 2 * PAD };
  const lh = lineCm(TITULO_PT);
  // no topo da célula, alinhado à linha dos rótulos (como no Anexo I)
  drawFitted(ctx, title, { ...inner, top: c.y + PAD, h: Math.max(lh, c.h - 2 * PAD) }, ctx.bold, TITULO_PT, {
    wrap: true,
  });
}

/** Texto de bloco suprimido (Notas 2–4): uma linha centrada na horizontal e na vertical (pela altura das maiúsculas). */
function drawSuppressed(ctx: DrawCtx, block: PlacedBlock): void {
  const capHalf = (ctx.regular.heightAtSize(VALOR_PT, { descender: false }) * CAP_RATIO) / 2;
  const baseline = block.y + block.h / 2 + capHalf / PT_PER_CM;
  const top = baseline - ascentPt(ctx.regular, VALOR_PT) / PT_PER_CM;
  const box = { x: AREA.x + PAD, top, w: AREA.w - 2 * PAD, h: lineCm(VALOR_PT) };
  drawFitted(ctx, block.texto ?? "", box, ctx.regular, VALOR_PT, { align: "center" });
}

/**
 * Rótulo no topo da caixa e valor logo abaixo. `reserveBottom` (cm) é deixado livre na base da caixa
 * (linha de Totais Aproximados no infoCompl). Devolve o y (cm) logo abaixo da última linha desenhada.
 */
function drawField(ctx: DrawCtx, f: PlacedField, reserveBottom = 0, text = f.text): number {
  const x = f.x + PAD;
  const w = f.w - 2 * PAD;
  let top = f.y + PAD;
  if (f.label !== null) {
    const pt = ROTULO_PT[f.labelStyle];
    drawFitted(ctx, f.label, { x, top, w, h: lineCm(pt) }, ctx.bold, pt);
    top += lineCm(pt);
  }
  if (!text) return top;
  const h = f.y + f.h - reserveBottom - top;
  const font = f.emphasis ? ctx.bold : ctx.regular;
  const n = drawFitted(ctx, text, { x, top, w, h }, font, VALOR_PT, {
    wrap: f.wrap === true,
    ...(f.maxChars !== undefined ? { maxChars: f.maxChars } : {}),
  });
  return top + n * lineCm(VALOR_PT);
}

/**
 * infoCompl com a linha de Totais Aproximados (Nota 10) logo abaixo da última linha do texto. Uma linha é
 * reservada na base ao ajustar o infoCompl, para os totais nunca saírem da caixa; infoCompl vazio ("-") →
 * os totais são a primeira linha.
 */
function drawInfoCompl(ctx: DrawCtx, f: PlacedField, totais: string): void {
  const lh = lineCm(VALOR_PT);
  const texto = f.text === "-" ? "" : f.text;
  const top = drawField(ctx, f, lh, texto);
  drawFitted(ctx, totais, { x: f.x + PAD, top, w: f.w - 2 * PAD, h: lh }, ctx.regular, VALOR_PT);
}

/**
 * Área de descrição do SERVIÇO PRESTADO (ver layout/servico.ts): descCodTrib quebra em até 3 linhas (as de que
 * precisa, sem tirar da descrição o rótulo e uma linha) e "Descrição do Serviço" começa logo abaixo da última linha
 * desenhada, ocupando toda a altura restante até a base do campo xDescServ. "..." só se o texto não couber.
 */
function drawServicoDescricao(ctx: DrawCtx, d: PlacedField, x: PlacedField): void {
  const lc = lineCm(VALOR_PT);
  const left = d.x + PAD;
  const w = d.w - 2 * PAD;
  const bottom = x.y + x.h;
  const precisa = fitText(sanitizeForFont(d.text, ctx.regular), {
    font: ctx.regular,
    sizePt: VALOR_PT,
    widthCm: w,
    heightCm: Number.MAX_SAFE_INTEGER,
    lineHeight: LINE_HEIGHT,
  }).lines.length;
  const n = linhasDescCodTrib(precisa, bottom - d.y);
  let top = d.y + PAD;
  drawFitted(ctx, d.text, { x: left, top, w, h: n * lc }, ctx.regular, VALOR_PT, { wrap: true });
  top += n * lc + PAD;
  if (x.label !== null) {
    drawFitted(ctx, x.label, { x: left, top, w, h: lineCm(SERVICO_ROTULO_PT) }, ctx.bold, SERVICO_ROTULO_PT);
    top += lineCm(SERVICO_ROTULO_PT);
  }
  if (x.text) drawFitted(ctx, x.text, { x: left, top, w, h: bottom - top }, ctx.regular, VALOR_PT, { wrap: true });
}

export function drawBlockText(ctx: DrawCtx, block: PlacedBlock, title: string | null, model: DanfseModel): void {
  if (block.mode === "suprimido") {
    drawSuppressed(ctx, block);
    return;
  }
  if (title) drawTitle(ctx, block, title);
  const descCodTrib = block.id === "servico" ? block.fields.find((f) => f.id === "descCodTrib") : undefined;
  const xDescServ = block.id === "servico" ? block.fields.find((f) => f.id === "xDescServ") : undefined;
  if (descCodTrib && xDescServ) drawServicoDescricao(ctx, descCodTrib, xDescServ);
  for (const f of block.fields) {
    if (SPECIAL.has(f.id) || (descCodTrib && xDescServ && (f === descCodTrib || f === xDescServ))) continue;
    if (block.id === "infoCompl" && f.id === "infoCompl") drawInfoCompl(ctx, f, model.totaisAproximados);
    else drawField(ctx, f);
  }
}
