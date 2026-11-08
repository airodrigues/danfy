import { degrees } from "pdf-lib";
import { CINZA_MARCA, type DrawCtx, PAGE_H_PT, PAGE_W_PT } from "./context.js";

// Marca d'água de NFS-e cancelada/substituída: Arimo Regular 60pt, K35, 45°, centrada na página.

const MARCA_PT = 60;
const ANGULO = 45;

export const MARCA_DAGUA = { cancelada: "CANCELADA", substituida: "SUBSTITUÍDA" } as const;

export function drawWatermark(ctx: DrawCtx, texto: string): void {
  const font = ctx.regular;
  const w = font.widthOfTextAtSize(texto, MARCA_PT);
  const h = font.heightAtSize(MARCA_PT, { descender: false });
  const a = (ANGULO * Math.PI) / 180;
  // ponto inicial da linha de base tal que o centro do texto (w/2, h/2) caia no centro da página
  const dx = (w / 2) * Math.cos(a) - (h / 2) * Math.sin(a);
  const dy = (w / 2) * Math.sin(a) + (h / 2) * Math.cos(a);
  ctx.page.drawText(texto, {
    x: PAGE_W_PT / 2 - dx,
    y: PAGE_H_PT / 2 - dy,
    size: MARCA_PT,
    font,
    color: CINZA_MARCA,
    rotate: degrees(ANGULO),
  });
}
