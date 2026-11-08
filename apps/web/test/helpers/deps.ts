import { renderSemAssinatura } from "@danfy/core/testing";
import { sql } from "drizzle-orm";
import type { GerarDeps } from "../../src/server/generation";
import { organizations } from "../../src/server/db/schema";
import { criarStorageMemoria, type StorageMemoria } from "../../src/server/storage";
import { criarBancoDeTeste, type BancoDeTeste } from "../db/pglite";

export interface DepsDeTeste extends GerarDeps {
  banco: BancoDeTeste;
  storage: StorageMemoria;
  /** Usuário e organização pessoal criados (o cadastro cria a organização por gatilho). */
  userId: string;
  orgId: string;
}

const USER_ID = "00000000-0000-4000-8000-000000000001";

/** PGlite + render direto (sem worker, sem verificar assinatura); o servidor usa a visão `service_role`. */
export async function criarDepsDeTeste(agora: () => Date = () => new Date("2026-11-08T15:00:00Z")): Promise<DepsDeTeste> {
  const banco = await criarBancoDeTeste();
  await banco.comoAuthAdmin().execute(sql`insert into auth.users (id, email) values (${USER_ID}, 'gera@exemplo.com')`);
  const orgId = (await banco.db.select().from(organizations))[0]!.id;
  return {
    banco,
    db: banco.comoServico(),
    storage: criarStorageMemoria(),
    render: (input) => renderSemAssinatura(input),
    agora,
    userId: USER_ID,
    orgId,
  };
}
