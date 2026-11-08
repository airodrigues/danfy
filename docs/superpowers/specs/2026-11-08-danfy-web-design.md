# Danfy Web — Design (Plano 2)

- **Data:** 2026-11-08
- **Status:** aguardando revisão
- **Base:** [`2026-11-07-danfy-design.md`](2026-11-07-danfy-design.md) (spec v1). Tudo da base continua valendo; esta spec detalha o app web (`apps/web`) e registra **o que muda ou entra**. Em conflito, esta spec prevalece.
- **Escopo:** uma entrega única com os três canais (conversor anônimo, área logada, API), administração, LGPD, retenção, documentação da API e publicação na Vercel. O plano de implementação é organizado em fases com pontos de conferência.

---

## 1. Objetivo e critérios de sucesso

Colocar o Danfy no ar com os três canais chamando o mesmo `render()` do `@danfy/core`:

- **Conversor anônimo:** gera e mostra o DANFSe sem cadastro. É a vitrine.
- **Área logada:** guarda o PDF por 90 dias e mantém o histórico.
- **API:** autenticada por chave.

Também entram a página de administração e a interface em PT e EN, com qualidade visual de produto comercial.

**Sucesso:**
- o mantenedor testa pelo navegador e pelo Postman num endereço público;
- todos os testes da seção 10 passam;
- nenhum XML é persistido em lugar algum.

**Prioridade:** qualidade e acabamento acima de prazo. O projeto também serve de estudo, então a clareza do código e dos testes importa.

---

## 2. Decisões desta spec

| # | Decisão |
|---|---|
| D1 | Uma entrega só (sem fatiar em sub-projetos), com fases internas no plano. |
| D2 | Idiomas **`pt`** e **`en`**, em vez de `pt-BR`. As URLs ficam em `/pt/...` e `/en/...`. O `Accept-Language` da API aceita qualquer `pt-*` como `pt`. O tipo `Locale` do `@danfy/core` muda de `"pt-BR" \| "en"` para `"pt" \| "en"`. |
| D3 | A home pública é o **conversor no topo + apresentação abaixo**, no layout **lado a lado**: texto de venda à esquerda e conversor à direita. Depois de gerar, o card do conversor vira o resultado com a visualização do PDF. |
| D4 | Depois de gerar, o resultado é **visualizado na própria página** antes do download. No modo anônimo, o PDF existe só na memória da aba. |
| D5 | **Tema claro e escuro**, seguindo o sistema da pessoa e com botão para trocar. A preferência fica num cookie. O DANFSe é sempre exibido em fundo branco. |
| D6 | Pedido de mais cota com o botão **"Preciso de mais"**: formulário, lista na administração e e-mail para o mantenedor. "Atender" aplica o limite especial. |
| D7 | Métricas com **Vercel Web Analytics**, sem cookies e sem aviso de cookies. O código já dispara os eventos do funil, mas eles só são registrados no plano Pro. |
| D8 | Interface **híbrida**. As páginas públicas usam componentes próprios, leves e renderizados no servidor. A área logada e a administração usam **UI5 Web Components for React**. Os dois lados usam os mesmos tokens de design. |
| D9 | Área logada no padrão **List Report com painel lateral**: ao clicar numa linha ou ao gerar, a lista encolhe e o detalhe abre à direita. O detalhe também tem uma URL própria em tela cheia. |
| D10 | O início usa os planos **gratuitos** da Vercel (Hobby) e do Supabase. Os planos Pro são exigidos no lançamento comercial (seção 9.3). |
| D11 | E-mails transacionais pelo **Resend**, via SMTP do Supabase Auth e chamadas diretas. Exige domínio verificado. Antes da compra do domínio, usa-se o remetente de teste. |
| D12 | O desenvolvimento usa um projeto **Supabase na nuvem (danfy-dev)**, sem Docker. Os testes de banco rodam em **PGlite** com as mesmas migrações. |

---

## 3. Estrutura do app

```
apps/web/
├── src/app/
│   ├── [locale]/                        pt | en  ("/" redireciona pelo navegador; padrão pt)
│   │   ├── (public)/                    componentes próprios, renderizados no servidor (SEO)
│   │   │   ├── page                     home: conversor + apresentação
│   │   │   ├── docs/api                 documentação da API (Scalar, auto-hospedado)
│   │   │   ├── privacidade | privacy    termos | terms   (pathnames traduzidos)
│   │   │   └── entrar | cadastro | recuperar-senha
│   │   ├── (app)/app/                   UI5 — área logada
│   │   │   ├── page                     List Report (histórico) com painel lateral
│   │   │   ├── geracoes/[id]            detalhe em tela cheia (mesmo componente do painel)
│   │   │   ├── chaves  configuracoes  perfil
│   │   └── (admin)/admin/               UI5 — is_platform_admin + MFA (aal2)
│   │       ├── page (visão geral)  limites  organizacoes  pedidos  auditoria
│   ├── api/
│   │   ├── v1/danfse/route.ts           API pública (Bearer)
│   │   ├── v1/openapi.json/route.ts     contrato gerado do Zod
│   │   ├── v1/postman.json/route.ts     coleção Postman gerada do OpenAPI
│   │   ├── web/danfse/route.ts          conversor do site (sessão ou Turnstile)
│   │   ├── web/pdf/[id]/route.ts        link assinado (5 min) para PDF guardado
│   │   └── cron/retencao/route.ts       limpeza diária (protegida por CRON_SECRET)
│   ├── sitemap.ts  robots.ts  opengraph-image
├── src/server/                          regras de negócio — sem React nem Next
│   ├── render/        executa @danfy/core em worker_thread com corte em 10 s
│   ├── identity/      sessão, chave de API, Turnstile, HMAC do IP
│   ├── quota/         reserva/devolução atômica, rajada por chave, Retry-After
│   ├── renders/       persistência do histórico + storage
│   ├── api-keys/  settings/  audit/  quota-requests/  account/  retention/  email/
│   ├── http/          contrato Zod, mapeamento DanfyError → HTTP, X-Request-Id, i18n de erros
│   └── db/            esquema Drizzle, cliente, migrações SQL
├── src/ui/tokens/     tokens de design (CSS custom properties, claro/escuro)
├── src/ui/public/     componentes próprios (botão, card, dropzone, visualizador…)
├── src/ui/app/        wrappers UI5 + tema Danfy gerado dos tokens
├── messages/pt.json  en.json
└── e2e/               Playwright
```

**Regras:**

- **Um único caminho de geração.** `server/render` recebe `{ xml, eventoXml?, options }` e devolve `RenderResult` ou `DanfyError`. As rotas `web/danfse` e `v1/danfse` só mudam identidade, cota e formato da resposta.
- **A geração roda em `worker_threads`.** O worker é reaproveitado entre requisições na mesma instância, e o trust store ICP-Brasil é carregado uma vez por worker. Se passar de 10 s, o worker é terminado e recriado, e a resposta é `ERRO_INTERNO` com `detalhes.motivo = "TEMPO_ESGOTADO"`.
- **Funções em runtime Node, região `gru1`.** `xmllint-wasm` entra em `serverExternalPackages`, e o `@danfy/core` é consumido como pacote do workspace (`transpilePackages`).
- **`server/` não importa Next.js nem React.** Ele recebe dependências (cliente do banco, storage, relógio, envio de e-mail) por parâmetro, o que permite testá-lo isolado.
- **Pathnames traduzidos só nas páginas públicas.** O app e a administração usam caminhos fixos. O idioma da interface vem do segmento `[locale]`, e o do perfil define o redirecionamento após o login.

---

## 4. Fluxo de geração

```
1. Entrada          tamanho ≤ xml_tamanho_max verificado antes de ler o corpo (Content-Length e stream)
                    multipart (xml, evento?, situacao?, canhoto?) ou application/xml (opções na query)
2. Identidade       anônimo  → token Turnstile (invisível) validado no servidor + HMAC(IP, segredo)
                    logado   → sessão Supabase (cookie, @supabase/ssr)
                    API      → Bearer dfy_live_… → SHA-256 → api_keys (não revogada)
3. Reserva de cota  UPDATE atômico "incrementa se quantidade < limite" (anon_usage | usage_monthly)
                    API: também api_key_rate (janela de 1 min, api_rajada_por_minuto)
                    sem cota → LIMITE_EXCEDIDO 429 + Retry-After (próxima 00:00 / dia 1, America/Sao_Paulo)
4. render()         worker, 10 s
5. Falha            devolve a reserva (decremento) e responde o erro tipado
6. Persistência     anônimo  → nada
                    logado/API → upload do PDF no storage → INSERT em renders (sucesso)
                                 ou INSERT em renders (erro, sem pdf_path)
                    falha no upload → devolve a cota, responde ERRO_INTERNO, sem linha órfã
7. Resposta         web: PDF (bytes) + cabeçalhos com metadados e id do render
                    API: PDF, ou JSON { id, chave, numero, pdfBase64, pdfUrl } com Accept: application/json
8. Descarte         XML e evento só existem na memória da requisição e do worker
```

**Regras:**

- **Dia e mês em `America/Sao_Paulo`.** O anônimo zera à meia-noite. A organização zera no dia 1, com `periodo = 'AAAA-MM'` local.
- **Limite efetivo** = `organizations.limite_mensal_override ?? settings.gratis_limite_mensal`. Só as gerações com sucesso contam.
- **IP do anônimo:** vem de `x-real-ip` (Vercel) e nunca é gravado em claro.
- **Situação:** se houver evento válido, ele prevalece. O campo manual só aparece na interface quando não há evento.
- **Sem deduplicação.** Cada chamada é uma geração. Na web, o botão fica desabilitado durante o envio.
- **Logs e Sentry** levam só `X-Request-Id`, canal, código, duração e `xml_sha256`. Ficam fora XML, PDF, IP, e-mail e o nome do arquivo enviado. O Sentry recebe um `beforeSend` que remove os corpos.
- **Visualização:**
  - o PDF é desenhado com **pdf.js** (`pdfjs-dist`) num canvas, o que garante o mesmo resultado no celular, onde o visualizador nativo não abre embutido;
  - o anônimo usa os bytes recebidos (Blob em memória);
  - o logado reabre o PDF por `api/web/pdf/[id]`, que redireciona para um link assinado de 5 minutos.

---

## 5. Dados

O modelo da spec base (§6) continua valendo, com estas mudanças.

**Ajustes:**

- `organizations.idioma_padrao` e `profiles.idioma` passam a aceitar `pt | en`.
- O tema não vai para o banco: fica no cookie `danfy-theme`.

**Novas tabelas:**

```
quota_requests   id, org_id, user_id, volume_mensal_estimado int, uso (web|api|ambos),
                 telefone?, mensagem? (≤ 1000), status (aberto|atendido|recusado),
                 limite_aplicado?, resolvido_por?, resolvido_em?, criado_em
api_key_rate     api_key_id, minuto timestamptz, quantidade   -- PK (api_key_id, minuto)
```

**Acesso:**

- As **leituras da área logada** (histórico, chaves, pedidos, uso) usam o cliente com a sessão do usuário. O RLS restringe por `memberships`.
- As **escritas** (cota, renders, chaves, settings, auditoria, pedidos, exclusão) passam por `server/` com a service role, que existe só no servidor.
- O RLS também protege essas tabelas como segunda barreira.
- `settings`, `settings_audit`, a lista de todos os `quota_requests` e os dados de outras organizações só são acessíveis a `is_platform_admin`, e no servidor exigem também `aal2` (MFA).

**Pedido de limite:**
- uma organização pode ter no máximo **um pedido aberto** por vez;
- ao criar, é enviado um e-mail para `ADMIN_NOTIFY_EMAIL`;
- "Atender" grava `limite_mensal_override`, `limite_aplicado` e uma entrada em `settings_audit`, numa transação.

**Exclusão de conta (LGPD), executada nesta ordem:**
1. Remove os objetos do storage em `pdfs/{org_id}/`.
2. Apaga a organização; o cascade leva junto renders, api_keys, quota_requests, usage_monthly e memberships.
3. Apaga o usuário em `auth.users` (Admin API).
4. Encerra a sessão.

A confirmação exige digitar o e-mail. Se algum passo falhar, a operação pode ser repetida sem efeito colateral (idempotente).

**Retenção:** um cron diário às 03:00 BRT (06:00 UTC) faz o seguinte:
- apaga, em lotes, os objetos do storage e os `renders` vencidos;
- apaga `api_key_rate` com mais de 1 dia, `anon_usage` com mais de 2 dias e `usage_monthly` com mais de 13 meses.

---

## 6. API pública

O contrato é o da spec base (§5), com estes complementos:

- **Esquemas Zod** em `server/http/contract.ts` são a fonte única. O `openapi.json` é gerado deles, e a coleção do Postman é gerada do OpenAPI, com a variável `{{apiKey}}` e `{{baseUrl}}`.
- **Idioma das mensagens de erro:** `Accept-Language` (`pt*` → `pt`, outros → `en`); se ausente, o `idioma_padrao` da organização; por fim, `pt`.
- **Página `/docs/api`:**
  - Scalar auto-hospedado;
  - introdução, autenticação, cotas, tabela de erros com o que fazer;
  - exemplos em curl, Node (fetch), Python (requests) e C# (HttpClient);
  - botões "Baixar OpenAPI" e "Baixar coleção do Postman".
- **CORS:** a API não habilita CORS. Ela é feita para servidores, e a chave não deve ir para o navegador.
- **Sem endpoints extras na v1:** a cota é informada nos cabeçalhos de cada resposta.

---

## 7. Interface

### 7.1 Design

- **Tokens únicos** em `src/ui/tokens` (cores, tipografia, espaçamento, raio, sombra, claro e escuro), inspirados no Horizon, sem nomes, termos, logos ou a fonte "72" da SAP.
  - Os componentes próprios consomem os tokens como CSS custom properties.
  - O tema UI5 é ajustado sobrescrevendo os parâmetros de tema com os mesmos valores.
- **Fonte da interface:** pilha do sistema (`Segoe UI`, `system-ui`, …). O PDF continua com Arimo.
- **Ícones:** Lucide (ISC) nas páginas públicas. Na área UI5, os ícones de `@ui5/webcomponents-icons` (Apache 2.0) são aceitos.
- **Responsivo:**
  - no celular, a home empilha texto e conversor;
  - o histórico vira lista de cards;
  - o painel lateral vira tela cheia.
- **Acessibilidade:** contraste AA nos dois temas, foco visível e dropzone operável por teclado.

### 7.2 Público

- **Home (D3):**
  - Shell Bar com a logo Danfy e os links "Como funciona", "API" e "Perguntas", além de PT|EN, tema, "Entrar" e "Criar conta grátis".
  - **Coluna esquerda, texto de venda:**
    - o selo "Processamos e descartamos — seu XML nunca é armazenado";
    - o título "Gere o DANFSe a partir do XML da NFS-e Nacional";
    - o subtítulo (NT-008 v1.02, assinatura validada, grátis sem cadastro);
    - as tags "Assinatura ICP-Brasil", "Esquema oficial" e "Servidores no Brasil".
  - **Coluna direita, conversor:**
    - dropzone;
    - "+ XML do evento (opcional)";
    - "Situação", só sem evento;
    - "Canhoto";
    - o contador "X de N gerações hoje";
    - o botão "Gerar DANFSe".
  - **Depois de gerar:**
    - o card vira o resultado: selo "Assinatura válida", nº, prestador, valor líquido, visualização da página, "Baixar PDF" e "Gerar outro";
    - a coluna esquerda ganha o convite "Gostou? Crie uma conta grátis…".
  - **Erro:** o card mostra o código, a mensagem e o que fazer, por exemplo "este arquivo é uma DPS; envie a NFS-e autorizada".
  - **Seções abaixo:**
    - Por que o Danfy (3 cards);
    - Como funciona (3 passos);
    - Para desenvolvedores (texto + exemplo em curl + link para os docs);
    - Grátis × com conta (tabela com "precisa de mais? fale conosco");
    - Perguntas frequentes;
    - faixa final com "Criar conta grátis".
  - **SEO:**
    - metadados por idioma, `hreflang`, `sitemap.xml` e `robots.txt`;
    - imagem Open Graph;
    - JSON-LD `SoftwareApplication` + `FAQPage`.
- **Docs da API:** conforme §6.
- **Privacidade e Termos:** PT e EN, explicando o "processamos e descartamos", a retenção, os subprocessadores (Vercel, Supabase, Cloudflare, Resend, Sentry) e os direitos LGPD. **Os textos precisam de revisão jurídica do mantenedor** antes do lançamento.
- **Entrar, Cadastro e Recuperar senha:**
  - e-mail e senha, Google e Microsoft;
  - Turnstile no cadastro e na recuperação;
  - confirmação de e-mail obrigatória.
- **404 e erro** com a marca Danfy.

### 7.3 Área logada (UI5)

- **Shell Bar:**
  - logo Danfy;
  - Histórico, Chaves de API, Configurações e Docs;
  - PT|EN e tema;
  - avatar com Perfil e Sair.
- **Histórico, o List Report (D9):**
  - **Área de envio compacta no topo**, com evento, situação e canhoto, este pré-marcado conforme o padrão da organização.
  - **Card "Uso do mês"** com barra e o link **"Preciso de mais"**, que abre um diálogo com volume estimado, uso, telefone e mensagem.
  - **Filtros:** período (7, 30 ou 90 dias, ou personalizado), status (sucesso ou erro), canal (web ou API) e busca por chave, número ou CNPJ/CPF.
  - **Colunas:** data, NFS-e, tomador, valor, canal e status. As linhas de erro mostram o código.
  - **Clique numa linha:** abre o painel lateral com metadados, selo de assinatura, data de expiração, visualização, "Baixar PDF" e ⤢ (abre `/app/geracoes/[id]`).
  - **Linhas de erro:** o painel mostra o código, a explicação e o que fazer, além do `X-Request-Id`.
  - **Gerar pela área de envio** insere a linha no topo e abre o painel dela.
  - **Estado vazio:** guia de três passos (gerar o primeiro PDF, criar uma chave, ver a documentação).
  - **Paginação:** por cursor, 50 por página.
- **Chaves de API:**
  - "Criar chave" pede um nome. O diálogo mostra a chave **uma única vez**, com botão de copiar e aviso.
  - A lista mostra nome, prefixo (`dfy_live_abcd…`), criação, último uso e revogar (com confirmação).
- **Configurações da organização:** nome, canhoto padrão e idioma padrão das mensagens da API.
- **Perfil:**
  - nome, idioma e tema;
  - alterar senha, quando o login é por e-mail;
  - **Excluir conta**, numa zona de perigo, com a confirmação por e-mail.

### 7.4 Administração (UI5, `is_platform_admin` + MFA)

- **Primeiro acesso:** sem MFA cadastrado, o fluxo leva ao cadastro de TOTP. Sem `aal2` na sessão, pede o código.
- **Visão geral:** gerações por dia (30 dias, sucesso × erro), erros por código, maiores organizações do mês e pedidos abertos.
- **Limites globais:**
  - os cinco settings: `anon_limite_diario`, `gratis_limite_mensal`, `retencao_dias`, `xml_tamanho_max` e `api_rajada_por_minuto`;
  - validação de faixa e confirmação;
  - auditoria automática.
- **Organizações:** busca por nome, slug ou e-mail do dono; uso do mês; limite efetivo; definir ou remover o limite especial, com auditoria.
- **Pedidos de limite:** lista com filtro de status. **Atender** pede o novo limite e aplica. **Recusar** pede um motivo opcional. O mantenedor responde ao cliente por fora.
- **Auditoria:** lista de `settings_audit` com alvo, chave, de → para, quem e quando.

---

## 8. Segurança

O que estava na spec base (§9) continua valendo. Complementos:

- **CSP com nonce** por requisição (`script-src 'self' 'nonce-…'`), permitindo apenas:
  - `challenges.cloudflare.com` (Turnstile);
  - o endpoint do Supabase (`connect-src`);
  - o Vercel Insights;
  - o Sentry;
  - `blob:` em `img-src`/`worker-src` para o pdf.js.
- O Scalar e o pdf.js são servidos pelo próprio domínio, sem CDN.
- **Rotas:**
  - `/app/*` exige sessão;
  - `/admin/*` exige `is_platform_admin` e `aal2`;
  - a verificação é feita no servidor (layout e rotas), não só no middleware.
- **Cron:** `Authorization: Bearer ${CRON_SECRET}`.
- **Uploads:** só `.xml`, com tamanho verificado no cliente e no servidor. O conteúdo não é logado.
- **Turnstile:** o token é validado no servidor a cada geração anônima e no cadastro. Se faltar ou for inválido, a resposta é 401 `NAO_AUTENTICADO`, com `detalhes.motivo = "TURNSTILE"` e mensagem específica.
- **Chaves de API:**
  - `dfy_live_` + 32 bytes aleatórios em base62;
  - só SHA-256 e o prefixo (12 caracteres) são guardados;
  - a comparação é feita por hash.
- **Segredos** só em variáveis de ambiente: `.env.local`, git-ignorado, e Vercel. **Nunca no chat nem no repositório.** Existe um `.env.example` com os nomes.

---

## 9. Operação

### 9.1 Ambientes

| | Local | Preview (cada push) | Produção |
|---|---|---|---|
| App | `pnpm dev` | Vercel (URL temporária) | Vercel `gru1`, domínio próprio |
| Banco | Supabase **danfy-dev** | Supabase **danfy-dev** | Supabase **danfy-prod** (`sa-east-1`) |

- **Migrações:** o Drizzle Kit gera o SQL em `apps/web/src/server/db/migrations`, e o RLS e as funções são escritos em SQL na mesma pasta.
  - Na dev, as migrações são aplicadas durante o desenvolvimento.
  - Na produção, só por comando explícito (`pnpm db:migrate:prod`), nunca automático no deploy.
- **CI (GitHub Actions)** a cada push e PR: `pnpm lint`, `typecheck`, testes do core, testes do web (unitários, PGlite e API) e build. O Playwright roda sob demanda (`workflow_dispatch`) e localmente, contra a dev.
- **Dockerfile opcional:** saída `standalone` do Next.js, documentada no README. Não é usado no deploy padrão.

### 9.2 Variáveis de ambiente

`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `IP_HMAC_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_NOTIFY_EMAIL`, `CRON_SECRET`, `SENTRY_DSN` (opcional), `NEXT_PUBLIC_SENTRY_DSN` (opcional).

### 9.3 Contas e planos

Cada conta ganha um passo a passo no plano, no momento em que for necessária.

| Serviço | Uso | Início | Lançamento comercial |
|---|---|---|---|
| GitHub | código (privado) | ✓ já criado | — |
| Vercel | hospedagem, analytics, cron | Hobby (grátis) | **Pro** (US$ 20/mês). O Hobby proíbe uso comercial e não registra eventos personalizados do Analytics. |
| Supabase | banco, auth, storage | Free (2 projetos) | **Pro** em danfy-prod (US$ 25/mês). O Free pausa após 7 dias sem uso e não tem backup. |
| Cloudflare | Turnstile | grátis | grátis |
| Resend | e-mails | grátis (remetente de teste) | grátis até 3 mil/mês, **domínio verificado** |
| Google Cloud / Microsoft Entra | login social | grátis | grátis |
| Sentry | erros | opcional | grátis no início |
| Registro.br | domínio | — | ~R$ 40/ano |

**Antes de abrir para clientes:**
- comprar o domínio e verificá-lo no Resend;
- mudar Vercel e Supabase prod para Pro;
- revisar Privacidade e Termos;
- configurar o primeiro `is_platform_admin` com MFA.

---

## 10. Testes

| Camada | Ferramenta | Cobertura |
|---|---|---|
| Motor | Vitest (existente) | os testes atuais continuam passando, ajustados para `Locale = "pt" \| "en"` |
| Regras do servidor | Vitest + PGlite | reserva e devolução de cota com requisições concorrentes; virada de dia e mês em `America/Sao_Paulo`; limite especial; rajada por chave; hash e revogação de chave; pedido de limite (um aberto, atender aplica e audita); retenção; exclusão de conta; auditoria de settings |
| RLS | Vitest + PGlite (`auth.uid()` simulado) | usuário não lê dados de outra organização; não-admin não lê settings, auditoria ou pedidos alheios |
| API | Vitest chamando os handlers | autenticação; multipart e `application/xml`; respostas PDF e JSON; todos os códigos de erro com o HTTP correto; `Retry-After`; mensagens em PT e EN; `X-Request-Id`; cabeçalhos de cota |
| Worker | Vitest | corte em 10 s retorna `ERRO_INTERNO`/`TEMPO_ESGOTADO`, recria o worker e devolve a cota |
| Privacidade | Vitest | um XML com marcador "isca" passa por sucesso e por erro; o marcador não aparece em logs, eventos do Sentry, linhas do banco nem no storage |
| Contrato | Vitest | `openapi.json` válido (OpenAPI 3.1); coleção Postman gerada com a requisição `POST /api/v1/danfse` |
| Ponta a ponta | Playwright (dev) | anônimo gera e visualiza; erro de DPS; cadastro e confirmação; geração logada abre o painel; download; chave criada e usada via API; "Preciso de mais" → atendido no admin → limite novo; troca de idioma e tema; exclusão de conta |
| Visual | Playwright (capturas) | home (antes e depois), histórico com painel, chaves, admin, nos temas claro e escuro, em desktop (1280) e celular (390) |
| Acessibilidade | @axe-core/playwright | sem violações *serious*/*critical* nas telas principais |

**Dados de teste:** os XMLs anonimizados de `packages/core/test/fixtures/anon/`. `fixtures-private/` nunca é usado em CI.

---

## 11. Fora do escopo deste plano

- Lote/ZIP.
- DANFE modelo 55.
- Convites e equipes.
- Cobrança e planos pagos automáticos.
- Webhooks.
- SDKs publicados.
- Domínio separado para a API: fica configurável e pode ser adicionado depois sem mudar código.

---

## 12. Pontos a confirmar na implementação

1. **Versões:** usar as versões estáveis do Next.js, UI5 Web Components for React, next-intl, Drizzle e @supabase/ssr no início da implementação, e registrá-las no plano.
2. **`worker_threads` na Vercel:** confirmar o comportamento com Fluid Compute (reuso do worker e memória). Se não for viável, cair para `AbortController` + execução no mesmo thread com o limite da função (`maxDuration` 15 s), documentando o risco.
3. **SSR do UI5:** confirmar a estratégia na área logada (carregar só no cliente com esqueleto). A área logada não depende de SEO.
4. **Microsoft Entra:** conta pessoal + corporativa (tenant `common`).
