import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../../src/server/db/schema";
import type { Db } from "../../src/server/db/client";

const aqui = dirname(fileURLToPath(import.meta.url));
const pastaMigracoes = join(aqui, "../../src/server/db/migrations");

export interface BancoDeTeste {
  /** Superusuário (dono do esquema): usar para montar cenários. */
  db: Db;
  /** Sessão com `set role authenticated` e `request.jwt.claim.sub = userId`. */
  comoUsuario(userId: string): Promise<Db>;
  /** Papel do GoTrue: só INSERT em auth.users (cadastro de usuários). */
  comoAuthAdmin(): Db;
  /** Sessão com `set role service_role` (bypassrls), como o servidor real. */
  comoServico(): Db;
  fechar(): Promise<void>;
}

/**
 * O PGlite tem uma única conexão: não existe "sessão por usuário". Cada visão devolvida
 * por `comoUsuario`/`comoServico` é um proxy do cliente que, a cada consulta, faz
 * `set role` + `set_config(jwt.sub)`, executa e volta com `reset role`. As chamadas são
 * serializadas numa fila para que as visões não se atropelem. Transações abertas por
 * `db.transaction` rodam inteiras sob o papel da visão.
 */
function visao(pg: PGlite, fila: { p: Promise<unknown> }, papel: string, sub: string | null): Db {
  const preparar = async () => {
    await pg.exec(`set role ${papel}`); // papel vem de lista fixa, nunca de entrada
    await pg.query("select set_config('request.jwt.claim.sub', $1, false)", [sub ?? ""]);
  };
  const sob = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = fila.p.then(async () => {
      await preparar();
      try {
        return await fn();
      } finally {
        await pg.exec("reset role");
      }
    });
    fila.p = run.catch(() => undefined);
    return run;
  };
  const proxy = new Proxy(pg, {
    get(alvo, prop) {
      if (prop === "query" || prop === "exec" || prop === "transaction") {
        const original = (alvo as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[prop as string]!;
        return (...args: unknown[]) => sob(() => original.apply(alvo, args));
      }
      const v = (alvo as unknown as Record<string | symbol, unknown>)[prop];
      return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(alvo) : v;
    },
  });
  return drizzle(proxy, { schema }) as unknown as Db;
}

export async function criarBancoDeTeste(): Promise<BancoDeTeste> {
  const pg = new PGlite();
  await pg.exec(readFileSync(join(aqui, "supabase-stub.sql"), "utf8"));
  // Mesma lista/ordem (journal) que o drizzle migrator usa em produção.
  for (const migracao of readMigrationFiles({ migrationsFolder: pastaMigracoes })) {
    for (const trecho of migracao.sql) await pg.exec(trecho);
  }
  const fila = { p: Promise.resolve() as Promise<unknown> };
  return {
    db: drizzle(pg, { schema }) as unknown as Db,
    comoUsuario: async (userId) => visao(pg, fila, "authenticated", userId),
    comoAuthAdmin: () => visao(pg, fila, "supabase_auth_admin", null),
    comoServico: () => visao(pg, fila, "service_role", null),
    fechar: () => pg.close(),
  };
}

/** `db.execute` devolve `{ rows }` no PGlite e um array no postgres-js. */
export function linhas<T = Record<string, unknown>>(resultado: unknown): T[] {
  if (Array.isArray(resultado)) return resultado as T[];
  return ((resultado as { rows?: T[] }).rows ?? []) as T[];
}

/** Mensagem completa de um erro, incluindo `cause` (o drizzle embrulha o erro do driver). */
export function mensagemDoErro(e: unknown): string {
  const partes: string[] = [];
  let atual: unknown = e;
  while (atual instanceof Error) {
    partes.push(atual.message);
    atual = (atual as { cause?: unknown }).cause;
  }
  return partes.join(" | ");
}
