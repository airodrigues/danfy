import type * as PdfJs from "pdfjs-dist";

let carregado: Promise<typeof PdfJs> | undefined;

/**
 * Carrega o pdf.js só no navegador, sob demanda. O worker sai do próprio domínio
 * (empacotado pelo webpack); nada vem de CDN.
 */
export function carregarPdfJs(): Promise<typeof PdfJs> {
  carregado ??= import("pdfjs-dist").then((pdfjs) => {
    // Respeita um workerSrc já definido (testes em Node usam um file://).
    pdfjs.GlobalWorkerOptions.workerSrc ||= new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    return pdfjs;
  });
  return carregado;
}
