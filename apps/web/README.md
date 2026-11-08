# @danfy/web

App web do Danfy (Next.js, App Router, next-intl pt/en). O motor de geração é o `@danfy/core`, consumido como código-fonte (`transpilePackages`).

## Comandos

Use Node 22 ou superior.

```
pnpm --filter @danfy/web dev        # servidor local; "/" redireciona para "/pt"
pnpm --filter @danfy/web build
pnpm --filter @danfy/web test       # vitest
pnpm --filter @danfy/web typecheck
```

Variáveis de ambiente: copie `.env.example` para `.env.local`. O passo a passo das contas está em `docs/setup/contas.md`. Nunca versione valores nem os cole em chats.

## Versões fixadas (Tarefa 2, 2026-11-08)

| Pacote | Versão |
|---|---|
| next | 16.4.5 |
| react / react-dom | 19.3.1 |
| next-intl | 4.14.9 |
| vitest | 5.1.0 |
| @vitejs/plugin-react | 6.2.1 |
| jsdom | 31.0.0 |
| @testing-library/react | 16.3.3 |
| @testing-library/user-event | 14.6.8 |
| @testing-library/jest-dom | 7.0.1 |
| @types/react / @types/react-dom | 19.3.0 |
| drizzle-orm | 0.45.4 |
| drizzle-kit | 0.31.11 |
| postgres | 4.1.0 |
| @electric-sql/pglite | 0.5.15 |
| tsx | 4.23.15 |
| @types/node | 22.20.5 |
| @next/eslint-plugin-next (raiz) | 16.4.5 |
| eslint-plugin-react-hooks (raiz) | 7.1.1 |

## Banco de dados

Esquema em `src/server/db/schema.ts` (Drizzle). Migrações em `src/server/db/migrations`: `0000_inicial.sql` é gerada (`pnpm --filter @danfy/web db:generate`) e `0001_rls_funcoes.sql` é escrita à mão (FKs para `auth.users`, funções de cota, gatilho de cadastro, RLS, grants e seed dos settings). Mudanças futuras no esquema: edite `schema.ts`, rode `db:generate`; SQL que o Drizzle não modela vai em migração `--custom`.

```
pnpm --filter @danfy/web db:migrate        # aplica as pendentes em DATABASE_URL (lê .env.local)
pnpm --filter @danfy/web db:migrate:prod   # idem, com a confirmação --prod
```

**Guarda de produção.** O script considera o alvo produção se `DANFY_ENV=prod` **ou** se o host do `DATABASE_URL` contém `DANFY_PROD_DB_REF` (o ref do projeto Supabase de produção). Alvo de produção sem `--prod` é recusado; `--prod` com um ambiente não marcado como produção também é recusado (a flag e o ambiente precisam concordar). Defina `DANFY_PROD_DB_REF` no `.env.local` de quem tem acesso à produção.

**Segurança.** Usuários autenticados só têm políticas de leitura (por vínculo em `memberships`) e nenhuma de escrita: toda escrita passa por `server/` com a service role. As funções de cota são `security definer` e só `service_role` as executa. O bucket `pdfs` não é criado por migração (ver `docs/setup/contas.md`).

**Testes de banco.** Rodam em PGlite (Postgres em WASM, sem Docker) no projeto `server` do Vitest (ambiente node; a UI usa jsdom). `test/db/supabase-stub.sql` emula o que o Supabase já fornece (`auth.users`, `auth.uid()`, papéis); ele nunca entra em migração. `comoUsuario(id)` e `comoServico()` aplicam `set role` + claim JWT por consulta. Limite: o PGlite tem uma conexão só, então não há teste de concorrência real; a atomicidade das funções de cota é validada pela construção (upsert condicional numa instrução) e testada com chamadas sequenciais.

## Notas

- Next 16 marca a convenção `middleware.ts` como obsoleta em favor de `proxy.ts`. O arquivo continua funcionando e emite um aviso no build.
- O script inline do tema (`layout.tsx`) está sem nonce até a CSP chegar (Tarefa 21).
