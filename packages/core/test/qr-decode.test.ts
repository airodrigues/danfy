import jsQRModulo from "jsqr";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { mapDanfse } from "../src/documents/danfse/map.js";
import { computeLayout } from "../src/layout/flow.js";
import { drawDanfse } from "../src/pdf/draw.js";
import { buildInfNFSe } from "./helpers/nfse-builder.js";
import { renderPdfToPng } from "./helpers/pdf-text.js";

// jsqr é CJS com `export default` só nos tipos: sob NodeNext o import default tipa como o namespace.
type Decodificador = (dados: Uint8ClampedArray, largura: number, altura: number) => { data: string } | null;
const jsQR = ((jsQRModulo as unknown as { default?: Decodificador }).default ?? jsQRModulo) as unknown as Decodificador;

async function decodificarQr(pdf: Uint8Array, dpi: number): Promise<string | undefined> {
  const png = PNG.sync.read(await renderPdfToPng(pdf, dpi));
  return jsQR(new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.byteLength), png.width, png.height)
    ?.data;
}

describe("QR Code do DANFSe decodificável", () => {
  for (const [tpAmb, situacao] of [["1", "normal"], ["2", "cancelada"]] as const) {
    it(`tpAmb ${tpAmb}, ${situacao}: o QR rasterizado (150 e 300 dpi) decodifica para model.qrUrl`, async () => {
      const model = mapDanfse(buildInfNFSe({ tpAmb }));
      expect(model.qrUrl).toMatch(/^https:\/\//);
      const pdf = await drawDanfse(computeLayout(model, { canhoto: false }), model, situacao);
      expect(await decodificarQr(pdf, 300)).toBe(model.qrUrl);
      expect(await decodificarQr(pdf, 150)).toBe(model.qrUrl);
    }, 30_000);
  }
});
