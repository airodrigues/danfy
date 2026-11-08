import QRCode from "qrcode";
import type { PlacedField } from "../layout/flow.js";
import { cm2pt, type DrawCtx, drawFitted, PRETO, yPdf } from "./context.js";

// QR Code da consulta pública (NT-008 v1.02): nível M, sem margem, 1,52 × 1,52 cm, desenhado como vetor.

export const QR_TEXTO =
  "A autenticidade desta NFS-e pode ser verificada pela leitura deste código QR ou pela consulta da chave de acesso no portal nacional da NFS-e";
const QR_TEXTO_PT = 6;
const QR_TEXTO_LH = 1.1;

/** Módulos escuros desenhados como retângulos (sequências horizontais agrupadas). */
export function drawQr(ctx: DrawCtx, box: PlacedField, url: string): void {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = modules.size;
  const mod = cm2pt(box.w) / n;
  const x0 = cm2pt(box.x);
  const top = yPdf(box.y);
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!modules.get(r, c)) {
        c++;
        continue;
      }
      const start = c;
      while (c < n && modules.get(r, c)) c++;
      ctx.page.drawRectangle({
        x: x0 + start * mod,
        y: top - (r + 1) * mod,
        width: (c - start) * mod,
        // leve sobreposição vertical evita filetes brancos entre linhas no rasterizador
        height: mod + 0.01,
        color: PRETO,
      });
    }
  }
}

/** Texto de 3 linhas sob o QR; pode ocupar até `bottom` (fim do bloco) para nunca ser truncado. */
export function drawQrTexto(ctx: DrawCtx, box: PlacedField, bottom: number): number {
  const h = Math.max(box.h, bottom - box.y);
  return drawFitted(ctx, QR_TEXTO, { x: box.x, top: box.y, w: box.w, h }, ctx.regular, QR_TEXTO_PT, {
    wrap: true,
    align: "center",
    lineHeight: QR_TEXTO_LH,
  });
}
