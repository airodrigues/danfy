# @danfy/web

App web do Danfy: gera o DANFSe (PDF) a partir do XML da NFS-e Nacional, pela interface web (anônimo, com cota diária) e pela API `/api/v1/danfse` (chave de API). É um app Next.js 16 (App Router, `next-intl` pt/en, componentes UI5) que consome o motor `@danfy/core` como código-fonte (`transpilePackages`). Autenticação, banco (Postgres com RLS) e storage privado dos PDFs ficam no Supabase; as cotas e os limites vivem no banco e são aplicados em `src/server`, que é o único lugar com acesso à service role e a `process.env` (`src/server/deps.ts`, montado de forma preguiçosa). O XML nunca é persistido nem logado. Deploy na Vercel (funções Node, região `gru1`); a imagem Docker é opcional.

## Rodar localmente

Use Node 22 ou superior (`.nvmrc`) e pnpm (versão fixada em `packageManager` na raiz).

```
pnpm install
cp apps/web/.env.example apps/web/.env.local   # preencha; guia em docs/setup/contas.md
pnpm --filter @danfy/web db:migrate            # aplica as migrações no banco de DATABASE_URL
pnpm --filter @danfy/web dev                   # "/" redireciona para "/pt"
```

Variáveis de ambiente: `.env.example` lista todas (só nomes). Nunca versione valores nem os cole em chats.

## Scripts

```
pnpm --filter @danfy/web dev                      # next dev --webpack
pnpm --filter @danfy/web build                    # next build --webpack (saída standalone)
pnpm --filter @danfy/web test                     # vitest (projetos "server" e "ui")
pnpm --filter @danfy/web typecheck
pnpm --filter @danfy/web test:e2e                 # Playwright (Tarefa 23), contra E2E_BASE_URL
pnpm --filter @danfy/web db:generate              # nova migração a partir do schema.ts
pnpm --filter @danfy/web db:migrate               # aplica as pendentes
pnpm --filter @danfy/web db:migrate:prod          # idem, em produção (guarda abaixo)
pnpm --filter @danfy/web admin:promover <email>   # torna a conta administradora da plataforma (aceita --prod)
```

Não há script `chave:dev`: chaves de API são criadas pela própria interface (`/pt/app/chaves`). `admin:promover` exige que a conta já exista; no primeiro acesso a pessoa é levada a configurar o MFA. Os mesmos guardas de produção de `db:migrate` valem para ele.

Na raiz: `pnpm lint`, `pnpm typecheck` e `pnpm test` (Turborepo). Os testes de geração usam só `packages/core/test/fixtures/anon/`; `fixtures-private/` nunca é usado em testes do app nem no CI.

## Deploy

- **Vercel (oficial).** Projeto com Root Directory `apps/web`. Variáveis cadastradas no painel (Preview com o `danfy-dev`, Production com o `danfy-prod`), conforme `docs/setup/contas.md`. `vercel.json` fixa a região (`regions: ["gru1"]`, em vez de `preferredRegion` nas rotas, depreciado no Next 16) e agenda o cron de retenção (`0 6 * * *`, protegido por `CRON_SECRET`). Fora da Vercel (por exemplo, Docker) a região é a do host.
- **Docker (opcional).** `apps/web/Dockerfile` (multi-stage, `node:22-slim`, saída `standalone`, usuário não-root, porta 3000). Contexto de build é a raiz do repositório:

```
docker build -f apps/web/Dockerfile -t danfy-web .
docker run -p 3000:3000 --env-file apps/web/.env.local danfy-web
```

  As variáveis `NEXT_PUBLIC_*` são embutidas no build (use `--build-arg`/ajuste o Dockerfile para valores reais). O cron não existe fora da Vercel: agende uma chamada diária a `/api/cron/retencao` com `Authorization: Bearer $CRON_SECRET`.
- **CI.** `.github/workflows/ci.yml` (lint, typecheck, testes em série, build com valores falsos, build opcional da imagem) e `e2e.yml` (manual, contra uma URL de preview).

## Versões fixadas (Tarefa 2, 2026-11-08)

| Pacote | Versão |
|---|---|
| next | 16.4.5 |
| react / react-dom | 19.3.1 |
| next-intl | 4.14.9 |
| @vercel/analytics (Tarefa 12) | 2.0.1 |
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

## E2E (Playwright)

Specs em `apps/web/e2e`: `anonimo`, `preferencias`, `conta`, `api`, `admin`, `visual` (capturas) e `a11y` (axe, sem violações `serious`/`critical`). Navegador: `pnpm --filter @danfy/web exec playwright install chromium` (no Linux, `--with-deps`).

```
pnpm --filter @danfy/web test:e2e                      # build de produção local (porta 3100) + testes
E2E_SKIP_BUILD=1 pnpm --filter @danfy/web test:e2e     # reaproveita o .next já construído
E2E_BASE_URL=https://... pnpm --filter @danfy/web test:e2e   # contra um deploy; nenhum servidor local é iniciado
```

Sem nenhuma variável, rodam as páginas públicas, idioma/tema, redirecionamento de `/app`, o cartão de erro do conversor, as capturas visuais e o axe das páginas públicas. Os specs que precisam de backend real são pulados com o motivo no relatório.

| Variável | Para que serve |
|---|---|
| `E2E_BASE_URL` | Deploy alvo (sem ela, sobe o build local). |
| `E2E_PORT` | Porta do servidor local (padrão 3100). |
| `E2E_SKIP_BUILD` | `1` = só `start`, sem `build`. |
| `E2E_TURNSTILE_BYPASS` | Qualquer valor: o alvo usa as chaves de teste do Turnstile (sempre aprovam). Habilita os envios anônimos (DPS, malformado, XML válido). |
| `E2E_SUPABASE_URL`, `E2E_SUPABASE_SERVICE_ROLE_KEY` | Admin API do projeto de **dev**: cria usuários já confirmados e os apaga no fim. Habilita `conta`, `api`, exclusão de conta e telas logadas. |
| `E2E_USER_EMAIL`, `E2E_USER_PASSWORD` | Alternativa: usuário fixo (não é apagado). |
| `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, `E2E_ADMIN_TOTP_SECRET` | Administrador com MFA (segredo base32 do TOTP). Habilita `admin` e as capturas/axe do admin. |
| `E2E_XML_VALIDO_PATH` | Caminho local de um XML real com assinatura válida (os anonimizados não têm). Só o caminho é lido; o arquivo nunca é copiado. Nunca usar `fixtures-private/` no CI. |

**Segurança dos testes.** Traces ficam desligados (gravariam senhas, TOTP, XML e telas logadas); só `E2E_TRACE=1` os liga, e nunca no CI. Os artefatos de falha do CI duram 3 dias. A service role dos testes é recusada (antes de qualquer requisição) se `E2E_SUPABASE_URL` contiver o valor de `DANFY_PROD_DB_REF`, ou se o host de `E2E_BASE_URL` estiver em `E2E_PROD_HOST` (hosts de produção, separados por vírgula). Defina as duas em quem roda os testes. Use sempre o projeto de dev.

**Goldens.** Ficam em `e2e/__screenshots__/<plataforma>/visual.spec.ts/` (`snapshotPathTemplate` inclui a plataforma: fontes e renderização diferem entre Windows e Linux). Os de `win32` foram gerados localmente; os de `linux` (CI) ainda não existem: rode o workflow manual "E2E (manual)" com `atualizar_goldens` marcado, baixe o artefato `goldens-linux` e commite-o em `e2e/__screenshots__/linux/`. Para atualizar localmente: `pnpm --filter @danfy/web test:e2e --update-snapshots`. Capturas de telas logadas mascaram dados variáveis.

## Notas

- Next 16 renomeou `middleware.ts` para `proxy.ts`. O `src/proxy.ts` encadeia o next-intl e a renovação da sessão do Supabase (`@supabase/ssr`); `/api` fica fora do matcher (só chaves de API).
- Autenticação: cadastro e recuperação de senha e nova senha são Server Actions (mínimo de 10 caracteres imposto no servidor); o Turnstile segue como `captchaToken` e é validado pelo Supabase Auth (CAPTCHA nativo, também em entrar e reenviar confirmação); links de e-mail usam `token_hash` + `verifyOtp` (funcionam em outro aparelho); entrar, Google (`google`) e Microsoft (`azure`) usam o cliente do navegador (PKCE) e voltam por `/auth/callback`. Com várias memberships, a sessão usa a de dono (v1: uma organização por usuário).
- O script inline do tema (`layout.tsx`) está sem nonce até a CSP chegar (Tarefa 21).

## Geração e corte de tempo

`src/server/render/pool.ts` expõe `createRenderPool({ timeoutMs = 10_000, workerUrl? })` com `executar(input)` e `encerrar()`. Há dois caminhos com a mesma interface:

- **Worker (`workerUrl` informado):** um `worker_threads` reaproveitado, gerações em fila, `terminate()` no estouro e worker novo na chamada seguinte. Coberto por `test/server/render-pool.test.ts` (workers `.ts` carregados com `--import tsx`). Só `DanfyError` (`codigo`/`detalhes`) atravessa a fronteira; qualquer outro erro vira `ERRO_INTERNO` sem mensagem.
- **Mesmo thread (padrão, adotado em produção):** `render` roda no thread principal e perde a corrida (`Promise.race`) contra `timeoutMs`, rejeitando com `ERRO_INTERNO`/`TEMPO_ESGOTADO`.

**Por que o fallback.** Verificação de viabilidade (spec §12.2, `next build --webpack && next start` com rota temporária): o Next não empacota `new Worker(new URL("./worker.ts", import.meta.url))` no servidor; o arquivo `.ts` é só copiado para `.next/standalone`, o Node não consegue executá-lo e o pool devolve `ERRO_INTERNO`/`WORKER`. Tornar o worker viável exigiria um passo de build próprio (bundle do worker com esbuild, recursos embutidos e rastreamento do arquivo na Vercel), fora do escopo desta tarefa. **Risco aceito:** no estouro o trabalho continua rodando até terminar (não é interrompido) e ocupa a CPU da instância; a resposta ao cliente sai no prazo. Mitigações: `xml_tamanho_max` (1 MiB), `maxDuration = 30` e a cota.

**Ajustes necessários para o motor funcionar dentro do bundle do Next** (descobertos na verificação):

- O build e o `dev` usam `--webpack`: o Turbopack não resolve os imports `./x.js` -> `x.ts` do código-fonte do `@danfy/core`. No webpack isso é resolvido por `resolve.extensionAlias` em `next.config.ts`.
- Os binários do core (logo e fontes Arimo) são embutidos como módulo gerado (`src/reference/generated/assets-bin.ts`, base64 decodificado no carregamento, mesmo esquema de XSD e ICP-Brasil): sem `fs` nem `new URL`, então não dependem do caminho de build e rodam igual na Vercel. Verificado: render real (`renderSemAssinatura`, temporário) a partir do bundle em `next start` devolveu PDF de 110 324 bytes.
- `xmllint-wasm` (5.3.0, mesma versão do core) é dependência direta do app: só assim `serverExternalPackages` o mantém fora do bundle (ele cria um worker a partir do próprio `__dirname`).
