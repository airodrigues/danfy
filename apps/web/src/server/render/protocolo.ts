import { parentPort } from "node:worker_threads";
import { DanfyError, type RenderInput, type RenderResult } from "@danfy/core";

/** Mensagem do thread principal para o worker. */
export interface PedidoWorker {
  id: number;
  input: RenderInput;
}

/**
 * Resposta do worker. Em falha, só `codigo`/`detalhes` de um DanfyError atravessam a fronteira;
 * qualquer outro erro vira `{ ok: false }` sem mensagem (pode conter trechos do XML).
 */
export type RespostaWorker =
  | { id: number; ok: true; resultado: RenderResult }
  | { id: number; ok: false; erro?: { codigo: string; detalhes: Record<string, unknown> } };

/** Liga `parentPort` a uma função de geração; usado pelo worker real e pelos auxiliares de teste. */
export function servirRender(renderFn: (input: RenderInput) => Promise<RenderResult>): void {
  const porta = parentPort;
  if (!porta) throw new Error("servirRender deve rodar dentro de um worker_thread");
  porta.on("message", (pedido: PedidoWorker) => {
    renderFn(pedido.input).then(
      (resultado) => {
        const r: RespostaWorker = { id: pedido.id, ok: true, resultado };
        porta.postMessage(r);
      },
      (e: unknown) => {
        const r: RespostaWorker =
          e instanceof DanfyError
            ? { id: pedido.id, ok: false, erro: { codigo: e.codigo, detalhes: { ...e.detalhes } } }
            : { id: pedido.id, ok: false };
        porta.postMessage(r);
      },
    );
  });
}
