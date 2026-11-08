import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { verificarAlvo } from "./db-guard";

// Uso: pnpm db:migrate | pnpm db:migrate:prod  (lê DATABASE_URL de .env.local ou do ambiente)
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida.");
  verificarAlvo(process.env, url, process.argv.slice(2));

  const pasta = join(dirname(fileURLToPath(import.meta.url)), "../src/server/db/migrations");
  const client = postgres(url, { max: 1, prepare: false });
  try {
    await migrate(drizzle(client), { migrationsFolder: pasta });
    console.log("Migrações aplicadas.");
  } finally {
    await client.end();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
