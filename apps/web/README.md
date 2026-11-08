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
| @next/eslint-plugin-next (raiz) | 16.4.5 |
| eslint-plugin-react-hooks (raiz) | 7.1.1 |

## Notas

- Next 16 marca a convenção `middleware.ts` como obsoleta em favor de `proxy.ts`. O arquivo continua funcionando e emite um aviso no build.
- O script inline do tema (`layout.tsx`) está sem nonce até a CSP chegar (Tarefa 21).
