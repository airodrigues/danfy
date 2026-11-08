# Imagem OPCIONAL do app web (o deploy oficial é na Vercel). Contexto de build: a RAIZ do repositório.
#   docker build -f apps/web/Dockerfile -t danfy-web .
#   docker run -p 3000:3000 --env-file apps/web/.env.local danfy-web
# Variáveis NEXT_PUBLIC_* são embutidas no build: passe-as com --build-arg (NEXT_PUBLIC_SITE_URL é a principal).

FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
# A versão do pnpm vem do campo "packageManager" do package.json da raiz.
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc* ./
COPY packages/core/package.json packages/core/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter @danfy/web...

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/core packages/core
COPY apps/web apps/web
# NEXT_PUBLIC_SITE_URL é obrigatória no build de produção (obterSiteUrl lança sem ela) e fica embutida no
# bundle: passe a URL pública real com --build-arg NEXT_PUBLIC_SITE_URL=https://seu-dominio.
# Os demais valores são falsos: deps.ts é preguiçoso, nada é lido de verdade aqui.
ARG NEXT_PUBLIC_SITE_URL=https://build.invalid
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_SUPABASE_URL=https://build.invalid \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=build-falso \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=build-falso
# O build passa do heap padrão de ~2 GB do Node.
RUN NODE_OPTIONS=--max-old-space-size=6144 pnpm --filter @danfy/web build

FROM node:22-slim AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
RUN groupadd --system --gid 1001 danfy && useradd --system --uid 1001 --gid danfy danfy
# Em monorepo o standalone replica a árvore: o servidor fica em apps/web/server.js.
COPY --from=build --chown=danfy:danfy /app/apps/web/.next/standalone ./
COPY --from=build --chown=danfy:danfy /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=danfy:danfy /app/apps/web/public ./apps/web/public
USER danfy
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
