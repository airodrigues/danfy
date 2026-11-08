import { sql } from "drizzle-orm";
import type { Db } from "./client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Executa `fn` numa transação com o papel `authenticated` e o `sub` do JWT do usuário, exatamente como o
 * PostgREST do Supabase faz: o RLS (spec §5) passa a valer para tudo que `fn` ler. As configurações são
 * locais à transação (`set_config(..., true)`), então a conexão do pool volta limpa ao terminar.
 *
 * Escolha: uma conexão Drizzle única (a mesma dos testes, que rodam em PGlite) em vez de PostgREST, para
 * manter as consultas tipadas e testáveis com `listarRenders(db, ...)`; o `userId` vem sempre da sessão
 * validada no servidor (nunca de entrada do cliente).
 */
export async function comoUsuarioReal<T>(db: Db, userId: string, fn: (db: Db) => Promise<T>): Promise<T> {
  if (!UUID.test(userId)) throw new Error("userId inválido");
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('role', 'authenticated', true),
                 set_config('request.jwt.claim.sub', ${userId}, true),
                 set_config('request.jwt.claims', ${JSON.stringify({ sub: userId, role: "authenticated" })}, true)`,
    );
    return fn(tx as unknown as Db);
  });
}
