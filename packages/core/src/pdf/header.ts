import type { PDFDocument } from "pdf-lib";
import type { DanfseModel } from "../documents/danfse/model.js";
import type { PlacedBlock, PlacedField } from "../layout/flow.js";
import { LOGO_NFSE_PNG } from "../reference/assets.js";
import { CINZA_5, cm2pt, type DrawCtx, drawFitted, drawLines, fillRect, LINE_HEIGHT, PT_PER_CM, VERMELHO, yPdf } from "./context.js";

// Cabeçalho do DANFSe (NT-008 v1.02, item 2.4.5): logomarca, quadro de descrição e quadro município/ambiente.

const TITULO = ["DANFSe v2.0", "Documento Auxiliar da NFS-e"];
export const AVISO_HOMOLOGACAO = "NFS-e SEM VALIDADE JURÍDICA";
const TITULO_PT = 9;
const TITULO_LH = 1.05;
const MUNICIPIO_PT = 8;
const AMBIENTE_PT = 6;

const byId = (b: PlacedBlock, id: string): PlacedField | undefined => b.fields.find((f) => f.id === id);

/** Fundo cinza 5% do cabeçalho (desenhado com os demais fundos, antes da marca d'água). */
export function drawHeaderShading(ctx: DrawCtx, block: PlacedBlock): void {
  fillRect(ctx, 0.3, block.y, 20.4, block.h, CINZA_5);
}

/** Conteúdo do cabeçalho: logomarca e textos (o fundo é `drawHeaderShading`). */
export async function drawHeader(doc: PDFDocument, ctx: DrawCtx, block: PlacedBlock, model: DanfseModel): Promise<void> {
  const logo = byId(block, "logo");
  if (logo) {
    const img = await doc.embedPng(LOGO_NFSE_PNG);
    const s = Math.min(cm2pt(logo.w) / img.width, cm2pt(logo.h) / img.height);
    const w = img.width * s;
    const h = img.height * s;
    // alinhado à esquerda e centrado na vertical do quadro da logomarca
    ctx.page.drawImage(img, { x: cm2pt(logo.x), y: yPdf(logo.y + logo.h) + (cm2pt(logo.h) - h) / 2, width: w, height: h });
  }

  const titulo = byId(block, "titulo");
  if (titulo) {
    // entrelinha mais justa: com o aviso de homologação são 3 linhas de 9pt em 1,16 cm
    const lineHeight = TITULO_LH;
    const lh = (TITULO_PT * lineHeight) / PT_PER_CM;
    const n = TITULO.length + (model.homologacao ? 1 : 0);
    const top = titulo.y + (titulo.h - n * lh) / 2;
    const box = { x: titulo.x, top, w: titulo.w };
    drawLines(ctx, TITULO, box, ctx.bold, TITULO_PT, { align: "center", lineHeight });
    if (model.homologacao) {
      drawLines(ctx, [AVISO_HOMOLOGACAO], { ...box, top: top + TITULO.length * lh }, ctx.bold, TITULO_PT, {
        align: "center",
        color: VERMELHO,
        lineHeight,
      });
    }
  }

  const mun = byId(block, "municipio");
  if (mun && model.exibirMunicipioCabecalho) {
    const lh = (MUNICIPIO_PT * LINE_HEIGHT) / PT_PER_CM;
    const box = { x: mun.x + 0.05, top: mun.y + (mun.h - lh) / 2, w: mun.w - 0.1, h: lh };
    drawFitted(ctx, mun.text, box, ctx.regular, MUNICIPIO_PT, { align: "center" });
  }

  const amb: [string, string][] = [
    ["ambGer", "Ambiente Gerador: "],
    ["tpAmb", "Tipo de Ambiente: "],
  ];
  for (const [id, prefixo] of amb) {
    const f = byId(block, id);
    if (!f) continue;
    const lh = (AMBIENTE_PT * LINE_HEIGHT) / PT_PER_CM;
    const box = { x: f.x + 0.05, top: f.y + (f.h - lh) / 2, w: f.w - 0.1, h: lh };
    drawFitted(ctx, prefixo + f.text, box, ctx.regular, AMBIENTE_PT, { align: "center" });
  }
}
