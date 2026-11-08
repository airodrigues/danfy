import fontkit from "@pdf-lib/fontkit";
import { type PDFFont, PDFDocument } from "pdf-lib";
import { fitText, LINE_HEIGHT, lineCm, sanitizeForFont } from "../layout/fit.js";
import type { Medidor } from "../layout/servico.js";
import { ARIMO_REGULAR } from "../reference/assets.js";

/**
 * Medidor do motor de fluxo construído com o MESMO algoritmo de quebra (fitText), a mesma fonte (Arimo Regular) e a
 * mesma entrelinha (LINE_HEIGHT) do desenhador: a altura medida é exatamente a que o desenho ocupa.
 */
export function medidorDaFonte(font: PDFFont): Medidor {
  return (texto, larguraCm, sizePt) => {
    const { lines } = fitText(sanitizeForFont(texto, font), {
      font,
      sizePt,
      widthCm: larguraCm,
      heightCm: Number.MAX_SAFE_INTEGER,
      lineHeight: LINE_HEIGHT,
    });
    return lines.length * lineCm(sizePt);
  };
}

let cache: Promise<Medidor> | undefined;

/** Medidor com a Arimo Regular embutida (carregada uma vez por processo). */
export function medidorArimo(): Promise<Medidor> {
  cache ??= (async () => {
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    return medidorDaFonte(await doc.embedFont(ARIMO_REGULAR, { subset: true }));
  })().catch((e: unknown) => {
    cache = undefined;
    throw e;
  });
  return cache;
}
