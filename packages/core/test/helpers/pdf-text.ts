import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export interface PdfTextItem {
  str: string;
  fontName: string;
  size: number;
  x: number;
  y: number;
}

/** Extrai o texto de todas as páginas (itens com fonte, tamanho e posição em pontos PDF). */
export async function extractPdfText(pdf: Uint8Array): Promise<{ text: string; items: PdfTextItem[] }> {
  // pdfjs transfere o buffer para o worker: copiar para não invalidar o array do chamador.
  const doc = await getDocument({ data: pdf.slice(), useSystemFonts: false, isEvalSupported: false, verbosity: 0 })
    .promise;
  const items: PdfTextItem[] = [];
  const lines: string[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      for (const it of content.items) {
        if (!("str" in it)) continue;
        const [a, b, , , x, y] = it.transform as number[];
        items.push({
          str: it.str,
          fontName: it.fontName,
          size: Math.hypot(a ?? 0, b ?? 0),
          x: x ?? 0,
          y: y ?? 0,
        });
        lines.push(it.str);
        if (it.hasEOL) lines.push("\n");
      }
    }
  } finally {
    await doc.destroy();
  }
  return { text: lines.join(" "), items };
}
