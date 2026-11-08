// @vitest-environment jsdom
import { renderSemAssinatura } from "@danfy/core/testing";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";
import pt from "../../messages/pt.json";
import { PdfPreview } from "../../src/ui/public/PdfPreview";

import * as pdfjs from "pdfjs-dist";
import { pathToFileURL } from "node:url";

// jsdom: o worker falso precisa de um file://, não do http do vite.
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(
  resolve(__dirname, "../../node_modules/pdfjs-dist/build/pdf.worker.min.mjs"),
).href;

import { createCanvas, ImageData, Path2D } from "@napi-rs/canvas";

// jsdom não pinta canvas: delega o 2D a um canvas real (@napi-rs/canvas) do mesmo tamanho.
Object.assign(globalThis, { ImageData, Path2D });
type CanvasReal = import("@napi-rs/canvas").Canvas;
const reais = new WeakMap<HTMLCanvasElement, CanvasReal>();
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
  let real: CanvasReal | undefined = reais.get(this);
  if (!real || real.width !== this.width || real.height !== this.height) {
    real = createCanvas(this.width || 1, this.height || 1) as unknown as CanvasReal;
    reais.set(this, real);
  }
  return real.getContext("2d");
} as never;

const XML = resolve(__dirname, "../../../../packages/core/test/fixtures/anon/anon-prod-1.xml");

function montar(fonte: Uint8Array | string) {
  return render(
    <NextIntlClientProvider locale="pt" messages={pt}>
      <PdfPreview fonte={fonte} titulo="DANFSe" />
    </NextIntlClientProvider>,
  );
}

describe("PdfPreview", () => {
  afterEach(cleanup);

  it("carrega o PDF gerado de anon-prod-1.xml e desenha a página 1", async () => {
    const { pdf } = await renderSemAssinatura({ xml: readFileSync(XML, "utf8") });
    montar(pdf);
    const canvas = (await screen.findByTitle("DANFSe")) as HTMLCanvasElement;
    await waitFor(() => expect(canvas.dataset.pronto).toBe("true"), { timeout: 20_000 });
    expect(canvas.width).toBeGreaterThan(0);
    expect(canvas.dataset.paginas).toBe("1");
    expect(canvas.dataset.pagina).toBe("1");
    expect(screen.queryByRole("alert")).toBeNull();
  }, 30_000);

  it("mostra erro para bytes inválidos", async () => {
    montar(new Uint8Array([1, 2, 3]));
    expect((await screen.findByRole("alert", {}, { timeout: 20_000 })).textContent).toBe(
      pt.Preview.erro,
    );
  }, 30_000);
});
