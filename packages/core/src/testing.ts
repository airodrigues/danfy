import { renderInterno, type RenderDeps, type RenderInput, type RenderResult } from "./render.js";

/**
 * Trava de importação: este subcaminho desliga a verificação de assinatura e só pode existir em testes.
 * Exige `NODE_ENV=test` ou `VITEST` (o vitest define ambos); fora disso, importar `@danfy/core/testing` lança.
 */
export function exigirAmbienteDeTeste(env: NodeJS.ProcessEnv): void {
  if (env.NODE_ENV === "test" || (env.VITEST !== undefined && env.VITEST !== "")) return;
  throw new Error(
    "@danfy/core/testing só pode ser importado em testes (NODE_ENV=test ou VITEST definido): " +
      "renderSemAssinatura não verifica a assinatura da NFS-e e nunca deve ser usado em produção.",
  );
}

exigirAmbienteDeTeste(process.env);

/**
 * Igual a `render`, mas SEM verificar a assinatura da NFS-e (a do evento continua verificada).
 * Apenas para fixtures anonimizadas; nunca exportado pelo índice do pacote.
 */
export function renderSemAssinatura(input: RenderInput, deps: RenderDeps = {}): Promise<RenderResult> {
  return renderInterno(input, deps, false);
}
