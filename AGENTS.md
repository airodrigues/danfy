# Danfy — guia para agentes de código

Danfy é um SaaS que gera o **DANFSe** (PDF) a partir do XML da **NFS-e Nacional**, conforme a **NT-008 v1.02**.
Monorepo pnpm + Turborepo:

- `packages/core` (`@danfy/core`): motor puro. Detecta o documento, valida o esquema (XSD via `xmllint-wasm`) e a
  assinatura ICP-Brasil, mapeia os campos e desenha o PDF (pdf-lib). Não faz rede nem lê arquivos em tempo de execução
  (fontes, logo e cadeia ICP vêm embutidos em módulos gerados).
- `apps/web` (`@danfy/web`): Next.js 16 (App Router), next-intl (pt/en), Supabase (Auth, Storage), Drizzle (Postgres),
  UI5 Web Components só na área logada e no admin, API v1 com OpenAPI/Scalar/Postman.

Especificações e planos: `docs/superpowers/specs/` e `docs/superpowers/plans/`. Contas e implantação:
`docs/setup/contas.md`. Detalhes do app: `apps/web/README.md`; do motor: `packages/core/README.md`.

## Regras invioláveis

- **Nunca armazenar nem registrar em log o XML do cliente nem o certificado.** "Processamos e descartamos": só o PDF
  gerado fica guardado (conta logada, prazo de retenção). Logs passam por allowlist (`apps/web/src/server/log.ts`).
- **`fixtures-private/` tem notas reais de clientes**: nunca versionar, nunca imprimir nem copiar o conteúdo, nunca usar
  no CI. Testes usam só `packages/core/test/fixtures/anon/`. Ler essa pasta só com autorização explícita do mantenedor.
- **Segredos nunca no chat nem no git.** Ficam em `apps/web/.env.local` (ignorado) e nas variáveis da Vercel.
  Não imprimir o conteúdo de `.env.local`.
- Sem termos, logos ou a fonte "72" da SAP em conteúdo visível. Marca: só o texto "Danfy" até o mantenedor aprovar um logo.
- Commit/push só com consentimento. Antes de enviar arquivos novos sensíveis, mostrar a lista ao mantenedor.

## Ambiente (Windows + OneDrive)

- Node **22**: o `node` padrão do sistema é 18. Antes de qualquer `pnpm`/`node`, no Git Bash:
  `export PATH="/c/Users/airod/AppData/Roaming/nvm/v22.23.4:$PATH"`.
- `gh` (GitHub CLI) está instalado; no PowerShell, recarregar o PATH da máquina antes de usar.
- O OneDrive trava `apps/web/.next` (EPERM/"resource busy"): apagar a pasta e não deixar o shell dentro dela.
- Depois de mover/renomear a pasta do projeto: `pnpm install` (os links do pnpm no Windows usam caminho absoluto).

## Comandos

```sh
pnpm test            # core + web (turbo, --concurrency=1)
pnpm typecheck
pnpm lint
pnpm --filter @danfy/web dev      # next dev --webpack (http://localhost:3000)
pnpm --filter @danfy/web build    # next build --webpack; exige NEXT_PUBLIC_SITE_URL; use NODE_OPTIONS=--max-old-space-size=6144
pnpm --filter @danfy/web db:migrate          # migrations no danfy-dev (DATABASE_URL do .env.local)
pnpm --filter @danfy/web admin:promover <e-mail> [--prod]
UPDATE_GOLDEN=1 pnpm --filter @danfy/core exec vitest run test/visual.test.ts   # regrava goldens (revisar antes do commit)
```

Webpack, não Turbopack: o Turbopack não resolve os imports `./x.js → x.ts` do core.

## Convenções do código

- **`apps/web/src/server/deps.ts` é o único leitor de `process.env`** (há teste de guarda); toda variável nova entra
  também no `.env.example`.
- Mensagens de interface em `apps/web/messages/{pt,en}.json`, sempre nos dois idiomas, sintaxe ICU (chaves literais
  `{ }` precisam de aspas simples; há teste). Idiomas: **pt e en** (não "pt-BR").
- Arquivos em **UTF-8** com acentos (há teste contra mojibake). Textos, commits e PRs em português.
- **UI5:** todo módulo que importa `@ui5/...` importa `ui5-init` **primeiro** (teste de guarda). Componente React
  passado a um *slot* do UI5 (ex.: `midColumn`) precisa de um elemento DOM que receba o atributo `slot`.
- Novas rotas de geração: o `xmllint.wasm` precisa estar no pacote do deploy (`outputFileTracingIncludes` em
  `next.config.ts`; o CI confere).
- Erros de domínio: `DanfyError` (core) e `ErroApp` (web), com códigos estáveis; respostas de API trazem `X-Request-Id`.
- Banco: toda tabela com RLS; escrita só pelo servidor (service role); migrations novas em
  `apps/web/src/server/db/migrations` testadas com PGlite.
- TDD: teste que falha primeiro, depois o código. Mudanças visuais do PDF exigem goldens regerados e revisados.

## Fluxo de trabalho

1. Branch a partir do `main` (nunca commitar direto no `main`).
2. `pnpm typecheck && pnpm lint && pnpm test` verdes localmente.
3. Push, PR (`gh pr create --body-file ...`), aguardar o CI (`.github/workflows/ci.yml`).
4. CI verde → merge (`gh pr merge --merge --delete-branch`) → a Vercel publica o `main` na homologação.

Commits terminam com a linha de coautoria indicada pela ferramenta em uso.

## Ambientes

| Ambiente | Onde | Banco | Observações |
|---|---|---|---|
| Local | `localhost:3000` | Supabase `danfy-dev` | Turnstile com chaves de teste da Cloudflare; `DANFY_SENHA_MIN=6` |
| Homologação | `https://danfy.vercel.app` (projeto Vercel `danfy`, região gru1) | `danfy-dev` | `DANFY_ENV=dev`; confirmação de e-mail desligada no dev |
| Produção | futuro: 2º projeto Vercel + domínio próprio | `danfy-prod` | `DANFY_ENV=prod`; senha mínima sempre ≥ 10 |

- Administrador da plataforma: coluna `profiles.is_platform_admin` (via `admin:promover`); a área admin exige MFA (aal2).
- QR Code do DANFSe: produção → `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=`; produção restrita
  (`tpAmb = 2`) → `https://www.producaorestrita.nfse.gov.br/ConsultaPublica/?tpc=1&chave=`.
- Pendências do mantenedor (Google/Microsoft OAuth, Resend/SMTP, Turnstile real, domínio, revisão jurídica, marca):
  ver "Antes de abrir para clientes" em `docs/setup/contas.md`.

## Testando o app real

- Usuário temporário pelo Admin API do Supabase (service role do `.env.local`), sempre apagado ao final; e-mails
  `@example.com`.
- O Postman só envia arquivos fora da pasta de trabalho dele com "Allow reading files outside working directory".
- Em `next dev` a CSP libera `'unsafe-eval'` (necessário ao webpack de desenvolvimento); em produção, não.
