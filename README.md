# Danfy

Gerador de DANFSe (PDF) a partir do XML da NFS-e Nacional, conforme a NT-008 SE/CGNFS-e v1.02. Monorepo pnpm + Turborepo.

## Estrutura

| Caminho | O que é |
|---|---|
| `packages/core` | `@danfy/core`: o motor (XML, validação XSD, modelo e renderização do PDF). Ver `packages/core/README.md` |
| `apps/web` | `@danfy/web`: app Next.js (interface pt/en, API pública, contas, cotas, painel de administração). Ver `apps/web/README.md` |
| `docs/setup/contas.md` | Passo a passo das contas externas (Supabase, Vercel, Turnstile, Resend, Google, Microsoft, Sentry, domínio) |
| `docs/superpowers/specs/` | Especificações: `2026-11-07-danfy-design.md` (motor) e `2026-11-08-danfy-web-design.md` (app web, prevalece no que é do app) |
| `.github/workflows/` | CI (`ci.yml`) e E2E manual (`e2e.yml`) |

## Início rápido

Requer Node 22 ou superior (`.nvmrc`); o pnpm é o da versão fixada em `packageManager`.

```
pnpm install
pnpm lint
pnpm typecheck
pnpm test
cp apps/web/.env.example apps/web/.env.local   # preencha seguindo docs/setup/contas.md
pnpm --filter @danfy/web db:migrate
pnpm --filter @danfy/web dev
```

`fixtures-private/` (XMLs reais) fica fora do git e nunca entra em CI ou em imagens.
