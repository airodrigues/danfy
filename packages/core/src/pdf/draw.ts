import fontkit from "@pdf-lib/fontkit";
import { PDFDocument } from "pdf-lib";
import type { DanfseModel } from "../documents/danfse/model.js";
import { DANFSE_NT008_V102 } from "../layout/danfse-nt008-v1.02.js";
import type { BlockId } from "../layout/spec.js";
import type { PlacedPage } from "../layout/flow.js";
import { ARIMO_BOLD, ARIMO_REGULAR } from "../reference/assets.js";
import { drawBlockShading, drawBlockText } from "./block.js";
import { AREA, cm2pt, type DrawCtx, hLine, PAGE_H_PT, PAGE_W_PT, PRETO, yPdf } from "./context.js";
import { drawHeader, drawHeaderShading } from "./header.js";
import { drawQr, drawQrTexto } from "./qr.js";
import { drawWatermark, MARCA_DAGUA } from "./watermark.js";

export { QR_TEXTO } from "./qr.js";
export { AVISO_HOMOLOGACAO } from "./header.js";

export type Situacao = "normal" | "cancelada" | "substituida";

const BORDA_PT = 1;
const DIVISORIA_PT = 0.5;

const TITULOS = new Map<BlockId, string | null>(DANFSE_NT008_V102.blocks.map((b) => [b.id, b.title]));

/** Desenha o DANFSe (NT-008 v1.02) a partir do layout já calculado. Uma única página A4. */
export async function drawDanfse(layout: PlacedPage, model: DanfseModel, situacao: Situacao): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const ctx: DrawCtx = {
    page: doc.addPage([PAGE_W_PT, PAGE_H_PT]),
    regular: await doc.embedFont(ARIMO_REGULAR, { subset: true }),
    bold: await doc.embedFont(ARIMO_BOLD, { subset: true }),
  };
  doc.setTitle(`DANFSe ${model.chaveAcesso}`);
  doc.setProducer("Danfy");
  doc.setCreator("Danfy");

  const { blocks } = layout;

  // Ordem de pintura: fundos cinza → marca d'água → linhas → textos/QR. A marca fica atrás dos dados e das linhas
  // (legível, sem cobrir nada) e na frente dos fundos 5% (não é cortada pelas células de título).

  // 1. fundos cinza 5% (cabeçalho, títulos de bloco, campos sombreados)
  const cab = blocks.find((b) => b.id === "cabecalho");
  if (cab) drawHeaderShading(ctx, cab);
  for (const b of blocks) if (b.id !== "cabecalho") drawBlockShading(ctx, b, TITULOS.get(b.id) ?? null);

  // 2. marca d'água (NFS-e cancelada/substituída)
  if (situacao !== "normal") drawWatermark(ctx, MARCA_DAGUA[situacao]);

  // 3. divisórias de 0,5pt no topo de cada bloco (exceto o primeiro) e borda de 1pt da área
  blocks.slice(1).forEach((b) => hLine(ctx, AREA.x, b.y, AREA.w, DIVISORIA_PT));
  const last = blocks[blocks.length - 1];
  if (last) {
    const bottom = last.y + last.h;
    ctx.page.drawRectangle({
      x: cm2pt(AREA.x),
      y: yPdf(bottom),
      width: cm2pt(AREA.w),
      height: cm2pt(bottom - AREA.y),
      borderColor: PRETO,
      borderWidth: BORDA_PT,
    });
  }

  // 4. cabeçalho (logomarca + textos), textos dos blocos, QR Code
  if (cab) await drawHeader(doc, ctx, cab, model);
  for (const b of blocks) {
    if (b.id === "cabecalho") continue;
    drawBlockText(ctx, b, TITULOS.get(b.id) ?? null, model);
    const qr = b.fields.find((f) => f.id === "qr");
    if (qr) drawQr(ctx, qr, model.qrUrl);
    const qrTexto = b.fields.find((f) => f.id === "qrTexto");
    if (qrTexto) drawQrTexto(ctx, qrTexto, b.y + b.h);
  }

  return doc.save();
}
