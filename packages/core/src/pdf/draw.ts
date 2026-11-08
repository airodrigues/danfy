import fontkit from "@pdf-lib/fontkit";
import { PDFDocument } from "pdf-lib";
import type { DanfseModel } from "../documents/danfse/model.js";
import { DANFSE_NT008_V102 } from "../layout/danfse-nt008-v1.02.js";
import type { BlockId } from "../layout/spec.js";
import type { PlacedPage } from "../layout/flow.js";
import { ARIMO_BOLD, ARIMO_REGULAR } from "../reference/assets.js";
import { drawBlockShading, drawBlockText } from "./block.js";
import { AREA, cm2pt, type DrawCtx, hLine, PAGE_H_PT, PAGE_W_PT, PRETO, yPdf } from "./context.js";
import { drawHeader } from "./header.js";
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

  // 0. marca d'água ANTES do conteúdo (atrás de textos e linhas, para os dados continuarem legíveis);
  //    os fundos cinza desenhados depois podem cobri-la parcialmente (aceito pelo controlador)
  if (situacao !== "normal") drawWatermark(ctx, MARCA_DAGUA[situacao]);

  // 1. fundos (cabeçalho, títulos de bloco, campos sombreados)
  for (const b of blocks) if (b.id !== "cabecalho") drawBlockShading(ctx, b, TITULOS.get(b.id) ?? null);

  // 2. cabeçalho (fundo + logomarca + textos)
  const cab = blocks.find((b) => b.id === "cabecalho");
  if (cab) await drawHeader(doc, ctx, cab, model);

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

  // 4. textos dos blocos, QR Code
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
