import { renderInterno, type RenderDeps, type RenderInput, type RenderResult } from "./render.js";

/**
 * Igual a `render`, mas SEM verificar a assinatura da NFS-e (a do evento continua verificada).
 * Apenas para fixtures anonimizadas; nunca exportado pelo índice do pacote.
 */
export function renderSemAssinatura(input: RenderInput, deps: RenderDeps = {}): Promise<RenderResult> {
  return renderInterno(input, deps, false);
}
