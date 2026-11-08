import postgres from "postgres";
import { verificarAlvo } from "./db-guard";

// Uso: pnpm admin:promover <email> [--prod]  (lê DATABASE_URL de .env.local ou do ambiente)
// A pessoa precisa já ter criado a conta. O e-mail vem só da linha de comando; nada é impresso além do resultado.
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida.");
  const args = process.argv.slice(2);
  const email = args.find((a) => !a.startsWith("--"))?.trim();
  if (!email || !email.includes("@")) throw new Error("Uso: pnpm admin:promover <email> [--prod]");
  verificarAlvo(process.env, url, args);

  const client = postgres(url, { max: 1, prepare: false });
  try {
    const linhas = await client`
      update public.profiles set is_platform_admin = true
      where user_id = (select id from auth.users where lower(email) = lower(${email}))
      returning user_id`;
    if (linhas.length === 0) throw new Error("Nenhum usuário com esse e-mail. A conta precisa existir antes.");
    console.log("Administrador promovido. Na primeira entrada, a conta será levada a configurar o MFA.");
  } finally {
    await client.end();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
