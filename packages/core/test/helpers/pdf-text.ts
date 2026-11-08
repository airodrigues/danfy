import { createCanvas } from "@napi-rs/canvas";
import { getDocument, OPS, type PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs";

export interface PdfTextItem {
  str: string;
  /** Nome da fonte (BaseFont do PDF, ex.: "ABCDEF+Arimo-Bold"); o id interno do pdfjs se não resolvido. */
  fontName: string;
  size: number;
  x: number;
  y: number;
  /** Largura do item em pontos PDF. */
  width?: number;
  /** Cor de preenchimento RGB (0–1) vigente quando o texto foi desenhado; ausente se não for possível associar. */
  color?: number[];
}

interface ShownText {
  str: string;
  color: number[];
}

const loadOpts = (pdf: Uint8Array) => ({
  // pdfjs transfere o buffer para o worker: copiar para não invalidar o array do chamador.
  data: pdf.slice(),
  useSystemFonts: false,
  isEvalSupported: false,
  verbosity: 0,
});

function parseColor(args: unknown[]): number[] {
  const a0 = args[0];
  if (typeof a0 === "string" && /^#[0-9a-f]{6}$/i.test(a0)) {
    return [1, 3, 5].map((i) => parseInt(a0.slice(i, i + 2), 16) / 255);
  }
  return [0, 1, 2].map((i) => Number(args[i] ?? 0) / 255);
}

/**
 * getTextContent não informa cor. Percorre a lista de operadores acompanhando a cor de preenchimento
 * (setFillRGBColor/setFillGray, com pilha em save/restore) e registra o texto de cada showText.
 */
async function shownTexts(page: PDFPageProxy): Promise<ShownText[]> {
  const ops = await page.getOperatorList();
  const out: ShownText[] = [];
  let color = [0, 0, 0];
  const stack: number[][] = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = (ops.argsArray[i] ?? []) as unknown[];
    if (fn === OPS.save) stack.push(color);
    else if (fn === OPS.restore) color = stack.pop() ?? [0, 0, 0];
    else if (fn === OPS.setFillRGBColor) color = parseColor(args);
    else if (fn === OPS.setFillGray) {
      const g = Number(args[0] ?? 0);
      color = [g, g, g];
    } else if (fn === OPS.showText) {
      const glyphs = (args[0] ?? []) as unknown[];
      const str = glyphs
        .map((g) => (g && typeof g === "object" && "unicode" in g ? String((g as { unicode: string }).unicode) : ""))
        .join("");
      out.push({ str, color });
    }
  }
  return out;
}

/** Extrai o texto de todas as páginas (itens com fonte, tamanho, posição em pontos PDF e cor). */
export async function extractPdfText(pdf: Uint8Array): Promise<{ text: string; items: PdfTextItem[] }> {
  const doc = await getDocument(loadOpts(pdf)).promise;
  const items: PdfTextItem[] = [];
  const lines: string[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const shown = await shownTexts(page);
      const content = await page.getTextContent();
      let cursor = 0;
      for (const it of content.items) {
        if (!("str" in it)) continue;
        const [a, b, , , x, y] = it.transform as number[];
        let fontName = it.fontName;
        try {
          const f = page.commonObjs.get(it.fontName) as { name?: string } | undefined;
          if (f?.name) fontName = f.name;
        } catch {
          // fonte ainda não resolvida: mantém o id interno
        }
        const item: PdfTextItem = { str: it.str, fontName, size: Math.hypot(a ?? 0, b ?? 0), x: x ?? 0, y: y ?? 0, width: it.width };
        // Associação sequencial: o próximo showText com o mesmo texto (pdf-lib emite um Tj por linha).
        if (it.str.trim()) {
          for (let k = cursor; k < shown.length; k++) {
            if (shown[k]!.str === it.str) {
              item.color = shown[k]!.color;
              cursor = k + 1;
              break;
            }
          }
        }
        items.push(item);
        lines.push(it.str);
        if (it.hasEOL) lines.push("\n");
      }
    }
  } finally {
    await doc.destroy();
  }
  return { text: lines.join(" "), items };
}

/** Rasteriza a 1ª página em PNG (pdfjs-dist + @napi-rs/canvas). */
export async function renderPdfToPng(pdf: Uint8Array, dpi = 150): Promise<Buffer> {
  const doc = await getDocument(loadOpts(pdf)).promise;
  try {
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: dpi / 72 });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx as unknown as CanvasRenderingContext2D, viewport }).promise;
    return canvas.toBuffer("image/png");
  } finally {
    await doc.destroy();
  }
}
