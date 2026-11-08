// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import * as pdfjs from "pdfjs-dist";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import pt from "../../messages/pt.json";

pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(
  resolve(__dirname, "../../node_modules/pdfjs-dist/build/pdf.worker.min.mjs"),
).href;

// Envolve o pdf.js real para registrar cada tarefa de carga e espionar destroy().
const tarefas: { destroy: ReturnType<typeof vi.fn> }[] = [];
let liberarImport: (() => void) | undefined;
let segurarImport = false;

vi.mock("../../src/ui/public/pdfjs", () => ({
  carregarPdfJs: async () => {
    if (segurarImport) await new Promise<void>((r) => (liberarImport = r));
    return {
      ...pdfjs,
      getDocument: (o: Parameters<typeof pdfjs.getDocument>[0]) => {
        const tarefa = pdfjs.getDocument(o);
        const original = tarefa.destroy.bind(tarefa);
        const destroy = vi.fn(original);
        tarefa.destroy = destroy as never;
        tarefas.push({ destroy });
        return tarefa;
      },
    };
  },
}));

import { PdfPreview } from "../../src/ui/public/PdfPreview";

const envolver = (fonte: Uint8Array | string) => (
  <NextIntlClientProvider locale="pt" messages={pt}>
    <PdfPreview fonte={fonte} titulo="DANFSe" />
  </NextIntlClientProvider>
);

describe("PdfPreview limpeza", () => {
  beforeEach(() => {
    tarefas.length = 0;
    segurarImport = false;
  });
  afterEach(cleanup);

  it("desmontar durante o import não cria nem vaza documento", async () => {
    segurarImport = true;
    const erros = vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = render(envolver(new Uint8Array([1, 2, 3])));
    await waitFor(() => expect(liberarImport).toBeDefined());
    unmount();
    liberarImport!();
    await new Promise((r) => setTimeout(r, 100));
    expect(tarefas).toHaveLength(0); // getDocument nunca foi chamado
    expect(erros).not.toHaveBeenCalled(); // sem atualização de estado após desmontar
    erros.mockRestore();
  });

  it("desmontar durante a carga destrói a tarefa", async () => {
    const { unmount } = render(envolver(new Uint8Array([1, 2, 3])));
    await waitFor(() => expect(tarefas).toHaveLength(1));
    unmount();
    expect(tarefas[0]!.destroy).toHaveBeenCalled();
  });

  it("trocar a fonte destrói a tarefa anterior e carrega a nova", async () => {
    const { rerender } = render(envolver(new Uint8Array([1, 2, 3])));
    await waitFor(() => expect(tarefas).toHaveLength(1));
    rerender(envolver(new Uint8Array([4, 5, 6])));
    await waitFor(() => expect(tarefas).toHaveLength(2));
    expect(tarefas[0]!.destroy).toHaveBeenCalled();
    expect((await screen.findByRole("alert", {}, { timeout: 20_000 })).textContent).toBe(
      pt.Preview.erro,
    );
  }, 30_000);
});
