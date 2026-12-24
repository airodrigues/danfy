# ![Danfy](./.github/capa.jpg)

<p align="center">
  <a href="https://danfy.vercel.app/pt"><img src="./.github/botao.svg" alt="Testar Danfy" width="168"></a><br><sub>Ambiente de testes. Use dados fictícios.</sub>
</p>

Recebeu uma nota fiscal de serviço em XML e precisa de uma versão para leitura ou impressão? O Danfy transforma o XML da NFS-e Nacional em um DANFSe em PDF.

**TypeScript · Next.js · Supabase · pnpm · Turborepo**

## Do XML ao PDF

O [motor de geração](packages/core/README.md) lê o XML, valida sua estrutura contra o esquema XSD e organiza os campos que serão impressos no PDF. A [aplicação web](apps/web/README.md) expõe esse fluxo pela interface e pela API.

O projeto toma como referência a NT-008 SE/CGNFS-e v1.02. Para explorar o formato sem usar notas reais, consulte os [exemplos anonimizados](packages/core/test/fixtures/anon/).

## Estrutura

| Caminho | O que é |
|---|---|
| [`packages/core`](packages/core) | `@danfy/core`: o motor (XML, validação XSD, modelo e renderização do PDF). Ver `packages/core/README.md` |
| [`apps/web`](apps/web) | `@danfy/web`: app Next.js (interface pt/en, API pública, contas, cotas, painel de administração). Ver `apps/web/README.md` |
| [`docs/setup/contas.md`](docs/setup/contas.md) | Passo a passo das contas externas (Supabase, Vercel, Turnstile, Resend, Google, Microsoft, Sentry, domínio) |
| [`docs/superpowers/specs/`](docs/superpowers/specs/) | Especificações: `2026-11-07-danfy-design.md` (motor) e `2026-11-08-danfy-web-design.md` (app web, prevalece no que é do app) |
| [`.github/workflows/`](.github/workflows/) | CI (`ci.yml`) e E2E manual (`e2e.yml`) |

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

---

[Mais projetos de Alexandre Iglesias Rodrigues](https://github.com/airodrigues)
