# Guia de contas do Danfy

Passo a passo, em português, para criar as contas que o Danfy usa. Não é preciso saber programar: basta seguir na ordem e anotar cada valor no lugar indicado.

## Regra de ouro: segredos

- Chaves, senhas e tokens vão **somente** em dois lugares: o arquivo `apps/web/.env.local` (no seu computador) e as variáveis de ambiente da Vercel.
- **Nunca cole chaves no chat**, em e-mails, em issues do GitHub ou em capturas de tela. Se uma chave vazar, gere outra no painel do serviço e apague a antiga.
- O arquivo `.env.local` já é ignorado pelo git. O arquivo `apps/web/.env.example` lista só os **nomes** das variáveis, sem valores.
- Para começar: copie `apps/web/.env.example` para `apps/web/.env.local` e vá preenchendo conforme as seções abaixo.

## Resumo: conta, plano e variáveis

| # | Serviço | Início | Lançamento comercial | Variáveis |
|---|---|---|---|---|
| 1 | GitHub | já criado (privado) | — | nenhuma |
| 2 | Supabase | Free (2 projetos) | **Pro** em danfy-prod (US$ 25/mês) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` |
| 3 | Vercel | Hobby (grátis) | **Pro** (US$ 20/mês) | `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET` e todas as demais, cadastradas no painel |
| 4 | Cloudflare Turnstile | grátis | grátis | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` |
| 5 | Resend | grátis (remetente de teste) | grátis até 3 mil e-mails/mês, **domínio verificado** | `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_NOTIFY_EMAIL` |
| 6 | Google Cloud | grátis | grátis | configurado dentro do Supabase (sem variável no app) |
| 7 | Microsoft Entra | grátis | grátis | configurado dentro do Supabase (sem variável no app) |
| 8 | Sentry | opcional | grátis no início | `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` |
| 9 | Registro.br (domínio) | — | cerca de R$ 40/ano | `NEXT_PUBLIC_SITE_URL`, `EMAIL_FROM` |
| 10 | Segredos gerados por você | — | — | `IP_HMAC_SECRET`, `CRON_SECRET` |

---

## 1. GitHub

Já existe (repositório privado). Nada a fazer agora. Variáveis: nenhuma.

## 2. Supabase (banco, login e arquivos)

Você vai criar **dois projetos**, um para desenvolvimento e outro para produção. Assim, testes nunca tocam nos dados reais.

1. Acesse <https://supabase.com> e clique em **Start your project**. Entre com a conta do GitHub.
2. Crie uma organização (por exemplo, "Danfy") no plano **Free**.
3. Clique em **New project** e crie o primeiro projeto:
   - **Name:** `danfy-dev`
   - **Database Password:** clique em **Generate a password**, copie e guarde em um gerenciador de senhas. Você vai precisar dela no passo 6.
   - **Region:** **South America (São Paulo)**, que é a `sa-east-1`.
   - Clique em **Create new project** e aguarde alguns minutos.
4. Repita o passo 3 para o segundo projeto:
   - **Name:** `danfy-prod`
   - **Region:** **South America (São Paulo)** (`sa-east-1`) também.
   - Use outra senha de banco, diferente da dev.
5. Em cada projeto, crie o armazenamento privado dos PDFs:
   - Menu lateral **Storage**, depois **New bucket**.
   - **Name:** `pdfs`
   - Deixe **Public bucket desligado** (o bucket precisa ser **privado**).
   - Clique em **Create**.
6. Pegue os valores de cada projeto (comece pelo `danfy-dev`, que é o que vai no `.env.local`):
   - Menu **Project Settings**, depois **API Keys** (ou **API**). Copie:
     - **Project URL**, para `NEXT_PUBLIC_SUPABASE_URL`.
     - Chave **anon / publishable**, para `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
     - Chave **service_role / secret**, para `SUPABASE_SERVICE_ROLE_KEY`. Esta é muito poderosa: nunca vai para o navegador nem para o chat.
   - Botão **Connect** no topo, aba **ORM** ou **Connection string**, opção **Transaction pooler**. Copie a string e troque `[YOUR-PASSWORD]` pela senha do banco. Ela vai em `DATABASE_URL`.
7. Aplique as migrações do banco **antes de qualquer cadastro**. Com a `DATABASE_URL` do `danfy-dev` no `.env.local`, rode `pnpm --filter @danfy/web db:migrate`. Para a produção, troque a `DATABASE_URL` pela do `danfy-prod` (ou use o ambiente da produção) e rode `pnpm --filter @danfy/web db:migrate:prod`; esse comando só aceita o alvo de produção. As migrações criam as tabelas e o gatilho que cria a organização de cada novo usuário. Contas criadas **antes da migração 0001** não têm organização e, ao entrar, caem na tela `concluir-exclusao`; se isso acontecer, conclua a exclusão por ela e cadastre-se de novo depois de migrar.
8. Em **Authentication**, depois **URL Configuration**:
   - **Site URL:** `http://localhost:3000` (na produção, o endereço real do site).
   - **Redirect URLs:** o app volta do login (Google, Microsoft, confirmação de e-mail e recuperação de senha) sempre por `<site>/auth/callback`. Cadastre os três ambientes:
     - desenvolvimento: `http://localhost:3000/auth/callback`;
     - preview da Vercel: `https://*-SEU-TIME.vercel.app/auth/callback` (curinga, para os endereços de preview);
     - produção: `https://SEU-DOMINIO/auth/callback`.
   - A variável `NEXT_PUBLIC_SITE_URL` de cada ambiente precisa ser o endereço desse ambiente (é usada no login com Google/Microsoft, no sitemap e nos links do próprio app).
   - Os links dos e-mails (confirmação e recuperação) usam o **Site URL** do projeto Supabase (passo 12). Como o `danfy-dev` atende o desenvolvimento e os previews da Vercel, os e-mails enviados a partir de um preview apontam para `http://localhost:3000`. Para testar o fluxo de e-mail num preview, troque temporariamente o Site URL do `danfy-dev` para o endereço do preview.
9. Em **Authentication**, depois **Providers**, mantenha **Email** ativado com **Confirm email** ligado. Os provedores Google e Microsoft são ativados nas seções 6 e 7.
   - No **`danfy-dev`** dá para desligar **Confirm email** durante os testes (enquanto não houver SMTP próprio): o app detecta que o cadastro já criou a sessão e leva a pessoa direto à área logada. Para voltar a exigir a confirmação, basta religar a opção; nada muda no app. No **`danfy-prod`** deixe sempre ligado.
10. Em **Authentication**, depois **Sign In / Providers** (ou **Attack Protection**), ligue **Enable CAPTCHA protection**, escolha **Cloudflare Turnstile** e cole a **Secret Key** do Turnstile (seção 4). Faça isso nos dois projetos. O app envia o token do Turnstile ao Supabase (`captchaToken`) em cadastro, recuperação de senha, entrar com senha e reenviar confirmação; quem valida é o Supabase, então o endpoint público do Auth não pode ser chamado direto sem passar pelo CAPTCHA. Login com Google/Microsoft não usa CAPTCHA.
11. Em **Authentication**, **Sign In / Providers**, **Email** (ou **Password**), defina **Minimum password length = 10** nos dois projetos. No `danfy-dev` você pode baixar esse mínimo (por exemplo, 6) junto com `DANFY_SENHA_MIN=6` no `.env.local` (e no ambiente Preview da Vercel); o `danfy-prod` fica sempre em 10 (o app ignora valores menores que 10 em produção). O app também exige o mínimo configurado no servidor (10 por padrão), mas o Supabase precisa impor o mesmo mínimo no endpoint público. Na mesma tela, ligue **Secure password change** nos dois projetos: com ele, trocar a senha exige um login recente, o que protege a tela de Perfil caso alguém use uma sessão esquecida aberta.
12. **Depois de configurar o SMTP próprio (Resend, seção 5, passo 5)** — sem ele o Supabase não deixa editar os modelos e usa o padrão, cujo link só funciona no mesmo navegador do cadastro —, em **Authentication**, **Emails**, **Templates**, edite os dois modelos para que o link funcione em outro aparelho (o link padrão usa PKCE e só funciona no navegador onde o cadastro foi feito). O app aceita `token_hash`, `type` e `next` em `/auth/callback`. Os modelos montam a URL inteira a partir de `{{ .SiteURL }}` (e não de `{{ .RedirectTo }}`), para nunca gerar um link inválido caso o Supabase use o Site URL no lugar do redirecionamento. O `next` é sempre revalidado pelo app (só caminhos do próprio site são aceitos); o idioma vem de `{{ .Data.idioma }}` e, se faltar, o padrão é português:
    - **Confirm signup:** `<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=signup&next=/{{ if eq (printf "%v" .Data.idioma) "en" }}en{{ else }}pt{{ end }}/app%3Fconta%3Dnova">Confirmar e-mail</a>`
    - **Reset password:** `<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next={{ if eq (printf "%v" .Data.idioma) "en" }}/en/reset-password/new{{ else }}/pt/recuperar-senha/nova{{ end }}">Criar nova senha</a>`
    - Escreva o texto dos e-mails em português e inglês (o idioma do usuário está em `{{ .Data.idioma }}`).
    - Em **URL Configuration**, o `Site URL` e as Redirect URLs do passo 8 precisam estar corretos, porque `{{ .SiteURL }}` é o endereço usado nos links dos e-mails.

Ao preencher a Vercel (seção 3), os valores do `danfy-dev` vão em **Preview** e os do `danfy-prod` vão em **Production**.

Atenção: no plano Free o Supabase **pausa o projeto após 7 dias sem uso** e não tem backup. Por isso a produção precisa do plano **Pro** antes de abrir para clientes.

## 3. Vercel (hospedagem, analytics e cron)

1. Acesse <https://vercel.com> e entre com a conta do GitHub. Plano **Hobby** (grátis) para começar.
2. Clique em **Add New...**, depois **Project**, e importe o repositório do Danfy.
3. Em **Root Directory**, escolha `apps/web`.
4. Em **Settings**, depois **Environment Variables**, cadastre cada variável do `.env.example`:
   - Marque **Production** ou **Preview** conforme a seção 2 (dev em Preview, prod em Production).
   - Se o build falhar com `JavaScript heap out of memory`, crie também `NODE_OPTIONS` = `--max-old-space-size=6144` (Production e Preview). O build passa do limite padrão de memória do Node; o CI já usa esse valor.
   - `NEXT_PUBLIC_SITE_URL`: o endereço do site (URL temporária da Vercel no começo; o domínio próprio depois).
   - `CRON_SECRET`: veja a seção 10.
5. Em **Settings**, depois **Functions**, confira que a região é **São Paulo (gru1)**.
6. Em **Analytics**, clique em **Enable**.

**Homologação e produção.** O projeto `danfy` (`https://danfy.vercel.app`) é a **homologação**: todas as variáveis apontam para o `danfy-dev` e `DANFY_ENV=dev` (isso também permite `DANFY_SENHA_MIN` abaixo de 10 ali). A **produção** será um segundo projeto na Vercel, importando o mesmo repositório, com o domínio próprio, as variáveis do `danfy-prod` e `DANFY_ENV=prod`. Sem `DANFY_ENV=dev`, um deploy de Production da Vercel é tratado como produção.

Atenção: o plano Hobby **proíbe uso comercial** e não registra eventos personalizados do Analytics. Antes de abrir para clientes, mude para o **Pro** (US$ 20/mês).

## 4. Cloudflare Turnstile (proteção contra robôs)

1. Acesse <https://dash.cloudflare.com> e crie uma conta gratuita.
2. Menu lateral **Turnstile**, depois **Add widget**.
3. **Widget name:** `danfy`. Em **Hostnames**, adicione `localhost` (e, depois, o domínio do site e o domínio temporário da Vercel).
4. **Widget Mode:** Managed. Clique em **Create**.
5. Copie:
   - **Site Key**, para `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.
   - **Secret Key**, para `TURNSTILE_SECRET_KEY` (segredo: nunca no chat). A mesma Secret Key também vai no Supabase (seção 2, passo 10), que valida o CAPTCHA do login e do cadastro.

## 5. Resend (e-mails)

1. Acesse <https://resend.com> e crie uma conta gratuita.
2. Menu **API Keys**, depois **Create API Key** (permissão **Sending access**). Copie a chave para `RESEND_API_KEY`.
3. `EMAIL_FROM`: no início, use o remetente de teste do Resend, por exemplo `Danfy <onboarding@resend.dev>`. Com o domínio verificado (seção 9), troque por `Danfy <nao-responda@SEU-DOMINIO>`.
4. `ADMIN_NOTIFY_EMAIL`: o e-mail que receberá os avisos de pedidos de limite maior. É só o valor de reserva: depois do deploy, o destino definitivo é definido em **Admin, Limites** (campo de e-mail dos avisos), e a variável só é usada se esse campo ficar vazio.
5. E-mails de login (confirmação e recuperação de senha): o Supabase Auth envia com o próprio servidor de teste, que tem limite baixo. Configure o Resend como SMTP: no Supabase, **Authentication**, **Emails**, **SMTP Settings**, ative **Custom SMTP** com host `smtp.resend.com`, porta `465`, usuário `resend` e, como senha, a mesma chave `RESEND_API_KEY`; remetente igual ao `EMAIL_FROM`. Faça isso nos dois projetos. Esses valores ficam só no Supabase.

Atenção: o remetente de teste só entrega para o e-mail dono da conta. Para clientes, é preciso **verificar o domínio** no Resend (menu **Domains**).

## 6. Google Cloud (entrar com Google)

1. Acesse <https://console.cloud.google.com> e crie um projeto chamado `danfy`.
2. Menu **APIs e serviços**, depois **Tela de consentimento OAuth**: tipo **Externo**, nome do app "Danfy", seu e-mail de suporte. Escopos: `email`, `profile` e `openid`.
3. Menu **Credenciais**, depois **Criar credenciais**, depois **ID do cliente OAuth**, tipo **Aplicativo da Web**.
4. Em **URIs de redirecionamento autorizados**, cole o endereço de callback que o Supabase mostra em **Authentication**, **Providers**, **Google** (termina em `/auth/v1/callback`). Faça isso para o `danfy-dev` e, depois, para o `danfy-prod`.
5. Copie o **ID do cliente** e o **Segredo do cliente** e cole-os no Supabase, em **Authentication**, **Providers**, **Google**, e ative o provedor. Estes valores ficam só no Supabase: não há variável no app.

## 7. Microsoft Entra (entrar com Microsoft)

1. Acesse <https://entra.microsoft.com> com uma conta Microsoft e abra **Identidade**, depois **Aplicativos**, depois **Registros de aplicativo**, depois **Novo registro**.
2. **Nome:** `Danfy`. **Tipos de conta com suporte:** contas em qualquer diretório organizacional **e contas pessoais Microsoft** (tenant `common`).
3. **URI de redirecionamento** (tipo Web): o endereço de callback que o Supabase mostra em **Authentication**, **Providers**, **Azure (Microsoft)**.
4. Depois de criar, copie o **ID do aplicativo (cliente)**. Em **Certificados e segredos**, crie um **Novo segredo do cliente** e copie o **Valor** (aparece uma vez só).
5. No Supabase, em **Authentication**, **Providers**, **Azure**, cole o ID e o segredo; em **Azure Tenant URL**, use `https://login.microsoftonline.com/common`. Ative o provedor. Não há variável no app.
6. No app, o botão "Microsoft" usa o provedor `azure` do Supabase (é o nome que o Supabase dá ao login Microsoft). Com o tenant `common`, contas pessoais e de trabalho/escola funcionam. Em **Azure (Microsoft)** no Supabase, mantenha o e-mail como dado obrigatório: o Danfy associa a conta ao e-mail. O app já pede o escopo `email` ao Azure no login; se o e-mail não vier, confira em **Permissões de API** do registro do aplicativo se `email` (Microsoft Graph, delegada) está concedida.

## 8. Sentry (erros, opcional)

1. Acesse <https://sentry.io> e crie uma conta gratuita.
2. Crie um projeto, plataforma **Next.js**, nome `danfy-web`.
3. Copie o **DSN** para `SENTRY_DSN` e para `NEXT_PUBLIC_SENTRY_DSN`. Se preferir não usar o Sentry agora, deixe as duas vazias.

O Danfy nunca envia o conteúdo do XML ao Sentry, só códigos de erro e identificadores da requisição.

## 9. Domínio (Registro.br)

1. Acesse <https://registro.br>, crie o cadastro e registre o domínio escolhido (cerca de R$ 40/ano).
2. Na Vercel, em **Settings**, depois **Domains**, adicione o domínio e copie os registros DNS que ela mostrar para o painel do Registro.br.
3. Atualize `NEXT_PUBLIC_SITE_URL` na Vercel (Production) para `https://SEU-DOMINIO`.
4. No Resend, em **Domains**, adicione o domínio e copie os registros DNS (SPF e DKIM) para o Registro.br. Depois, atualize `EMAIL_FROM`.
5. Atualize também o Site URL e os Redirect URLs do Supabase e as origens do Turnstile (seções 2 e 4).

## 10. Segredos que você mesmo gera

`IP_HMAC_SECRET` e `CRON_SECRET` são textos aleatórios longos que não vêm de nenhum serviço. Gere um para cada, no terminal:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

- `IP_HMAC_SECRET`: usado para guardar o endereço IP dos visitantes de forma anônima (só o hash).
- `CRON_SECRET`: protege a rotina diária de limpeza. A Vercel envia esse valor automaticamente ao chamar a rotina.

Use valores **diferentes** na dev e na produção. Guarde-os só no `.env.local` e na Vercel.

---

## Antes de abrir para clientes

Marque cada item:

- [ ] Comprar o domínio e verificá-lo no Resend (seções 5 e 9).
- [ ] Mudar a Vercel para o plano **Pro** e o Supabase `danfy-prod` para o plano **Pro**.
- [ ] Revisar as páginas de Privacidade e Termos de uso.
- [ ] Depois do deploy, em **Admin, Limites, E-mails**, definir o **e-mail de contato público** (exibido em Privacidade e Termos; o padrão `contato@danfy.app.br` é provisório) e o **e-mail dos avisos** de pedidos de limite. Ambos podem ser alterados a qualquer momento, sem novo deploy, e cada mudança fica na auditoria.
- [ ] Configurar o primeiro administrador da plataforma (`is_platform_admin`) e ativar a verificação em dois passos (MFA) nessa conta. Crie a conta normalmente pelo cadastro e confirme o e-mail; depois, com `DATABASE_URL` apontando para o banco certo (`.env.local`), rode `pnpm --filter @danfy/web admin:promover seu@email.com` (em produção, acrescente `--prod` com `DANFY_ENV=prod`). Ao abrir `/pt/admin`, o app leva a conta à tela de MFA: escaneie o QR code no aplicativo autenticador e digite o código de 6 dígitos. Sem MFA verificado a área não abre; para quem não é administrador ela responde como página inexistente.
- [ ] Conferir que a produção usa valores próprios (projeto `danfy-prod`, segredos diferentes dos da dev) e que nenhuma chave foi parar em chat, e-mail ou repositório.
