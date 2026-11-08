import type { Db } from "../db/client";
import { settingsAudit } from "../db/schema";

/** Executor de consulta: o próprio `Db` ou a transação aberta por ele. */
export type Executor = Pick<Db, "insert" | "select" | "update">;

export async function registrarAuditoria(
  ex: Executor,
  a: { alvo: string; chave: string; de: unknown; para: unknown; por: string },
): Promise<void> {
  await ex.insert(settingsAudit).values({
    alvo: a.alvo,
    chave: a.chave,
    valorDe: a.de ?? null,
    valorPara: a.para ?? null,
    alteradoPor: a.por,
  });
}
