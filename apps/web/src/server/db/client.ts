import type { ExtractTablesWithRelations } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export { schema };

/**
 * Tipo estrutural comum ao driver real (postgres-js) e ao PGlite dos testes:
 * o código de `server/` só depende da API do query builder.
 */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema, ExtractTablesWithRelations<typeof schema>>;

export function createDb(url: string): Db {
  // prepare:false é exigido pelo pooler (pgbouncer em modo transaction) do Supabase.
  const client = postgres(url, { prepare: false, max: 5 });
  return drizzle(client, { schema }) as unknown as Db;
}
