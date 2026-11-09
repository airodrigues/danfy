# Danfy — Design (v1)

- **Data:** 2026-11-07
- **Status:** aguardando revisão
- **Escopo desta spec:** primeira versão do produto (DANFSe da NFS-e Nacional). DANFE NF-e modelo 55 fica fora do escopo, mas a arquitetura prevê sua inclusão.

---

## 1. Objetivo e contexto

**Danfy** é um SaaS web que gera o **DANFSe (PDF)** a partir do **XML da NFS-e de Padrão Nacional**, em conformidade com a **Nota Técnica SE/CGNFS-e nº 008, versão 1.02 (14/07/2026)**.

A API oficial de geração do DANFSe (ADN) foi suspensa em **03/08/2026** (NT-008, item 1). A partir daí, cada emissor, ERP ou sistema fiscal precisa gerar o próprio DANFSe. O Danfy atende essa necessidade.

**Modelo de negócio:** freemium para captação de clientes. O modo anônimo é a vitrine. O cadastro libera histórico, PDFs armazenados e API.

**Público:** empresas brasileiras, muitas com SAP/ERP e TI fora do Brasil, por isso a interface é bilíngue.

### 1.1 Premissas inegociáveis

1. **Nunca armazenar certificado digital do cliente.** Portanto, não há download de XML pela chave de acesso nem integração autenticada com o ambiente nacional.
2. **Nunca armazenar o XML** (nem o da nota, nem o do evento). O XML é o documento fiscal legal do cliente: é processado em memória e descartado. É o principal argumento de comunicação ("processamos e descartamos").
3. **Todo processamento acontece no servidor.** Não há geração no navegador; isso garante a validação de assinatura e os limites de uso.
4. **Assinatura digital inválida implica geração recusada** (`ASSINATURA_INVALIDA`), inclusive em homologação.
5. **O DANFSe é sempre em português** (documento oficial, sem previsão legal de versão em outro idioma). Só a interface e a documentação são multi-idioma.

### 1.2 Fora do escopo da v1

- Processamento em lote (vários XMLs ou ZIP), na web ou na API.
- DANFE NF-e modelo 55 (próximo módulo).
- Convites e equipes na organização (o modelo de dados já suporta).
- Planos pagos e cobrança (já existe o embrião: limite por organização).
- Documento de *billing*/invoice para exportação.
- Tradução do PDF.

---

## 2. Requisitos funcionais

| # | Requisito |
|---|---|
| RF1 | **Web anônima:** enviar um XML de NFS-e (e, opcionalmente, um XML de evento) e baixar o PDF. Nada é armazenado além de um contador de uso. |
| RF2 | **Web logada:** igual ao RF1. O PDF é armazenado e a execução entra no histórico (sucessos e erros). |
| RF3 | **API REST** autenticada por chave de API: envia o XML e recebe o PDF. A execução entra no histórico da organização. |
| RF4 | **Uma nota por vez** em todos os canais. |
| RF5 | **Situação cancelada/substituída** (marca d'água): pelo XML de evento (opcional) **ou** por um campo manual. O evento prevalece. A origem fica registrada no histórico. |
| RF6 | **Canhoto opcional:** desligado por padrão; configurável por organização e por requisição. |
| RF7 | **Histórico** com filtros (período, status, canal) e busca (chave, número, CNPJ), além do download do PDF. |
| RF8 | **Chaves de API:** criar (exibida uma única vez), listar, revogar. |
| RF9 | **Retenção:** PDFs e registros de histórico apagados automaticamente após N dias (padrão 90). |
| RF10 | **Limites:** anônimo N por dia por IP (padrão 10); organização N por mês (padrão 100). Valores globais configuráveis, com **override por organização**. |
| RF11 | **Página de administração:** editar limites globais, definir override por organização, ver resumo de uso e consultar a auditoria das alterações. |
| RF12 | **Interface em PT-BR e EN**, com mensagens de erro da API conforme `Accept-Language`. |
| RF13 | **Exclusão de conta** apaga PDFs, histórico e chaves (LGPD). |

---

## 3. Arquitetura

**Abordagem escolhida:** aplicação única em Next.js na Vercel + Supabase, num monorepo com o motor fiscal isolado.

**Alternativas descartadas:**
- **Interface e API separadas:** operação demais para um único mantenedor.
- **Tudo na Cloudflare:**
  - atrito do Next.js nos Workers;
  - as bibliotecas de assinatura XML dependem de APIs do Node;
  - o banco D1 não garante região no Brasil.

### 3.1 Estrutura do repositório

```
danfy/                         (pnpm workspaces + Turborepo)
├── packages/core/             motor fiscal — sem dependência de web, banco ou interface
│   ├── xml/                   leitura e normalização segura (fast-xml-parser, sem DTD/entidades)
│   ├── validation/            XSD oficial (xmllint-wasm) + XMLDSig (xml-crypto) + cadeia ICP-Brasil
│   ├── documents/danfse/      detecção, mapeamento XML→modelo (NT-008), regras de supressão e truncamento
│   ├── documents/danfe/       (futuro — NF-e 55, mesmo contrato)
│   ├── pdf/                   desenhista genérico por coordenadas (pdf-lib + fontkit), fontes embutidas, QR Code
│   └── reference/             tabelas IBGE, domínios de código, XSDs versionados, logo oficial, trust store ICP-Brasil
├── apps/web/                  Next.js (App Router) na Vercel, funções fixadas em gru1 (São Paulo)
│   ├── (public)               conversor (home), docs da API, privacidade, termos, login/cadastro
│   ├── (app)                  home "List Report" (histórico), detalhe, chaves de API, configurações, perfil
│   ├── (admin)                limites globais, override por organização, uso, auditoria
│   └── api/v1/                API REST pública + rota de cron de retenção
└── fixtures-private/          XMLs/PDFs reais do mantenedor — ignorado pelo git
```

### 3.2 Contrato do `core`

```ts
render(input: { xml: string; eventoXml?: string; options: RenderOptions })
  : Promise<RenderResult>          // ou lança DanfyError { codigo, detalhes }

RenderOptions = { situacao?: 'normal' | 'cancelada' | 'substituida'; canhoto: boolean }
RenderResult  = { pdf: Uint8Array; metadados: DocumentoMetadados; avisos: string[];
                  layoutVersao: string; motorVersao: string }
```

Cada tipo de documento implementa a interface `DocumentType`:

```ts
detectar(doc): boolean
validar(doc): void
mapear(doc, evento?): Model
layout(): LayoutSpec
```

A web e a API chamam exatamente o mesmo `render`.

### 3.3 Stack

| Camada | Escolha |
|---|---|
| Linguagem | TypeScript de ponta a ponta |
| App | Next.js (App Router), React |
| Interface | UI5 Web Components for React, tema Horizon com marca Danfy (inspirado no Fiori, **sem** nomes, termos ou logos da SAP) |
| Idiomas | next-intl (`pt-BR`, `en`) |
| Validação de entrada | Zod (também gera o OpenAPI) |
| Docs da API | OpenAPI + Scalar |
| Banco, autenticação e storage | Supabase, região `sa-east-1` (Postgres, Auth, Storage privado) |
| ORM e migrações | Drizzle |
| Hospedagem | Vercel, funções em `gru1`; Vercel Cron para a retenção |
| Anti-abuso | Cloudflare Turnstile + contadores no Postgres |
| PDF | pdf-lib + @pdf-lib/fontkit; `qrcode` |
| Fonte | **Arimo** (open source, mesmas métricas da Arial) em títulos e conteúdo |
| Monitoramento | Sentry, com remoção obrigatória do conteúdo de XML e PDF |
| Testes | Vitest, Playwright, comparação visual de PDF (pdfjs → PNG) |

**Domínio:** a definir (por exemplo, `danfy.app.br` para a web e `api.danfy.app.br` ou `danfy.api.br` para a API). Nome e marca ficam em arquivo de configuração.

---

## 4. Fluxo de dados

Os três canais compartilham o mesmo pipeline. Só muda o que acontece antes (identidade e limite) e depois (persistência).

| | Web anônima | Web logada | API |
|---|---|---|---|
| Identidade | Turnstile + hash do IP | Sessão Supabase | `Authorization: Bearer dfy_live_…` |
| Limite | N/dia por IP | N/mês por organização | N/mês por organização (mesma cota) + rajada por chave |
| Persistência | apenas o contador | PDF no storage + histórico | PDF no storage + histórico |

**Pipeline (`core.render`):**

1. Tamanho e formato: no máximo `xml_tamanho_max` (1 MB), UTF-8, XML bem formado → `ARQUIVO_GRANDE` / `XML_MALFORMADO`.
2. Detecção do tipo: NFS-e Nacional (raiz `<NFSe>`) → `TIPO_NAO_SUPORTADO`. Se a raiz for `<DPS>` (o pedido do emissor, sem chave nem assinatura do Sistema Nacional), `detalhes.motivo = "DPS"`, com a mensagem "Este arquivo é uma DPS; envie o XML da NFS-e autorizada".
3. Validação contra o XSD oficial → `XSD_INVALIDO`.
4. Assinatura XMLDSig da NFS-e + cadeia ICP-Brasil + validade na data da assinatura → `ASSINATURA_INVALIDA`.
5. Evento (opcional): XSD + assinatura + mesma chave de acesso → `EVENTO_INVALIDO`.
6. Mapeamento NT-008 → modelo → PDF de uma página → `ERRO_RENDERIZACAO`.
7. **Descarte** do XML e do evento (nunca vão para disco, log ou banco).

**Situação (RF5):** se houver evento válido, ele define a situação (`situacao_origem = evento`). Sem evento, vale o campo manual (`situacao_origem = manual`, exibido como "declarado pelo usuário"). Os códigos de evento de cancelamento e de substituição devem ser confirmados no leiaute oficial durante a implementação.

**Contagem de cota:** só as gerações com sucesso contam.

---

## 5. API pública

### `POST /api/v1/danfse`

**Entrada:**
- `multipart/form-data` com os campos:
  - `xml` (arquivo, obrigatório);
  - `evento` (arquivo, opcional);
  - `situacao` (`normal|cancelada|substituida`, opcional);
  - `canhoto` (`true|false`, opcional; padrão da organização).
- Ou corpo puro com `Content-Type: application/xml` (sem evento; as opções vão na query string).

**Saída:**
- Padrão: `200 application/pdf` (`Content-Disposition: attachment; filename="DANFSe-<chave>.pdf"`).
- Com `Accept: application/json`:

  ```json
  { "id": "...", "chave": "...", "numero": "...", "pdfBase64": "...", "pdfUrl": "<link assinado, 5 min>" }
  ```

**Cabeçalhos:** `X-Request-Id`, `X-Danfy-Quota-Limit`, `X-Danfy-Quota-Remaining`. Em caso de 429, também `Retry-After`.

**Erros:**

```json
{ "codigo": "ASSINATURA_INVALIDA", "mensagem": "<localizada>", "detalhes": { } }
```

| Código | HTTP | Quando |
|---|---|---|
| `NAO_AUTENTICADO` | 401 | Chave ausente, inválida ou revogada |
| `ARQUIVO_GRANDE` | 413 | Acima do limite configurado |
| `XML_MALFORMADO` | 422 | Não é XML bem formado |
| `TIPO_NAO_SUPORTADO` | 422 | Não é NFS-e Nacional |
| `XSD_INVALIDO` | 422 | Não segue o esquema oficial (`detalhes` indica o campo) |
| `ASSINATURA_INVALIDA` | 422 | Assinatura ausente, adulterada ou com certificado fora da cadeia ICP-Brasil |
| `EVENTO_INVALIDO` | 422 | Evento malformado, com assinatura inválida ou de outra chave |
| `LIMITE_EXCEDIDO` | 429 | Cota diária, mensal ou de rajada |
| `ERRO_RENDERIZACAO` | 500 | Falha na geração do PDF |
| `ERRO_INTERNO` | 500 | Falha inesperada (informar `X-Request-Id` ao suporte) |

**Documentação:** OpenAPI gerado a partir dos esquemas Zod, publicado em `/docs/api` com Scalar, em PT e EN.

---

## 6. Modelo de dados

Postgres (Supabase), esquema em Drizzle, **RLS em todas as tabelas** (acesso por vínculo de organização).

```
organizations   id, nome, slug, canhoto_padrao, idioma_padrao,
                limite_mensal_override (null = global), criado_em
profiles        user_id → auth.users, nome, idioma, is_platform_admin
memberships     org_id, user_id, papel (owner | admin | member)   -- v1: sempre 1 owner
api_keys        id, org_id, nome, prefixo, hash_sha256, criado_por, ultimo_uso_em, revogada_em
renders         id, org_id, user_id?, api_key_id?, canal (web|api), tipo_doc ('danfse'),
                status (sucesso|erro), codigo_erro?, chave?, numero?, competencia?,
                prestador_doc?, prestador_nome?, tomador_doc?, tomador_nome?, valor_liquido?,
                tp_amb?, situacao (normal|cancelada|substituida), situacao_origem (evento|manual)?,
                xml_sha256, pdf_path?, pdf_bytes?, layout_versao, motor_versao,
                duracao_ms, criado_em, expira_em
usage_monthly   org_id, periodo ('AAAA-MM'), quantidade
anon_usage      ip_hash (HMAC com segredo), dia, quantidade
settings        chave, valor (jsonb), atualizado_por, atualizado_em
settings_audit  id, alvo ('global' | org_id), chave, valor_de, valor_para, alterado_por, alterado_em
```

**Decisões:**
- **Toda conta nasce como uma organização de uma pessoa.** Convites entram depois, sem migração.
- **Limite efetivo** = `organizations.limite_mensal_override ?? settings.gratis_limite_mensal`.
- **Settings iniciais:**
  - `anon_limite_diario = 10`
  - `gratis_limite_mensal = 100`
  - `retencao_dias = 90`
  - `xml_tamanho_max = 1048576`
  - `api_rajada_por_minuto = 60`
- **Erros também entram no histórico** de usuários logados. Os campos `?` ficam nulos quando a falha ocorre antes da leitura.
- **`xml_sha256`** prova qual arquivo gerou o PDF sem guardar o arquivo.
- **IP anônimo** só como HMAC, nunca em claro.
- **Storage privado:** `pdfs/{org_id}/{AAAA}/{MM}/{render_id}.pdf`. Download sempre por link assinado de 5 minutos.
- **Retenção:** `expira_em` é calculado na criação. Um Vercel Cron diário apaga os objetos do storage e depois os registros vencidos. Mudar a retenção afeta só os registros novos.

---

## 7. Interface

**Identidade:** inspirada no Fiori/Horizon (densidade, Shell Bar, cards, tabelas de relatório, paleta sóbria em azul e cinza), sem termos, nomes ou logos da SAP. Os mockups aprovados estão em `.superpowers/brainstorm/` (não versionado).

### 7.1 Mapa de telas

| Área | Telas |
|---|---|
| **Público** | Conversor (home): promessa "não armazenamos seu XML", área de envio do XML com evento opcional, situação e canhoto, card de resultado com o selo "Assinatura válida", contador "X de N hoje" e convite para criar conta. Também: Docs da API, Privacidade/LGPD, Termos, Entrar e Cadastro. |
| **Logado** | **Home "List Report":** área de envio fixa no topo, uso do mês, histórico com filtros (período, status, canal) e busca (chave, nº, CNPJ); linhas de erro exibem o código. Também: detalhe da geração (metadados e download), Chaves de API, Configurações da organização (canhoto padrão, idioma) e Perfil (com excluir conta). |
| **Admin** | Visível apenas para `is_platform_admin`, com MFA obrigatório. Limites globais, override por organização (busca por organização e definição do limite), visão de uso (gerações por dia, erros por código, maiores organizações) e auditoria das alterações. |

---

## 8. Motor do DANFSe (conformidade com a NT-008 v1.02)

### 8.1 Layout declarativo

A tabela do item 2.4.5 é transcrita para `danfse-nt008-v1.02.layout.ts`. Cada campo tem:
- bloco e rótulo;
- caminho no XML;
- altura, largura, X e Y (cm);
- limite de caracteres;
- formatador (CNPJ, CPF, CEP, data, data e hora, moeda, percentual, descrição de domínio).

O desenhista é genérico. Uma nova NT significa nova especificação, não novo código.

### 8.2 Regras obrigatórias

- **Página única A4 retrato** (item 2.2), garantida por altura fixa dos blocos e por texto medido com as métricas reais da fonte. **A fonte nunca fica abaixo do mínimo**: o excesso é truncado com "...".
- **Supressões** (item 2.3, Notas 2, 3, 4 e 5): os blocos colapsam para a linha de 0,32 cm com o texto oficial. A altura liberada vai para "Descrição do Serviço" e "Informações Complementares". O mesmo vale para o canhoto desligado (item 2.3.3).
- **Destinatário:** usar o indicador do XML que diz se o destinatário é o próprio tomador (confirmar o nome do campo no XSD; provavelmente `indDest`). **Nunca** deduzir pela ausência do bloco.
- **Município no cabeçalho:** omitido quando o *item* do código de tributação nacional (dois primeiros dígitos de `cTribNac`) for `99`.
- **Informações Complementares** (Notas 7 a 10):
  - ordem obrigatória com prefixos e separador `|`;
  - truncamento só da parte variável (1997 caracteres);
  - a linha **"Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012"** é fixa e sempre impressa.
- **Nota 6:** linha de PIS/COFINS só para competência até 31/12/2026. Com `tpRetPisCofins = 1`:
  - Contribuições Sociais Retidas = `vRetCSLL + vPis + vCofins`;
  - PIS e COFINS são exibidos como 0,00.
- **Nota 12:** campo sem informação no XML é exibido como "-".
- **Chave de acesso:** `id` sem o prefixo "NFS", em um único bloco de 50 dígitos.
- **QR Code:** `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=<chave>` (produção restrita, `tpAmb = 2`: `https://www.producaorestrita.nfse.gov.br/ConsultaPublica/?tpc=1&chave=<chave>`, onde essas notas existem; a NT-008 só cita o de produção), com no mínimo 1,52 × 1,52 cm, em X 17,48 cm e Y 1,67 cm, e o texto complementar em 3 linhas de 6pt.
- **Tipografia** (item 2.4), sempre Arimo em preto K100:

  | Elemento | Tamanho | Estilo |
  |---|---|---|
  | Título de bloco | 7pt | negrito, caixa alta |
  | Rótulo de campo | 6pt (7pt na identificação, em caixa alta) | negrito |
  | Conteúdo | 7pt | normal |
  | Cabeçalho ("DANFSe v2.0" / "Documento Auxiliar da NFS-e") | 9pt | negrito |
  | Município no cabeçalho | 8pt | normal |
  | Ambiente gerador e tipo de ambiente | 6pt | normal |

- **Linhas e sombreamento** (item 2.2.3):
  - borda da página de 1pt e divisórias de 0,5pt;
  - cinza 5% no cabeçalho, nos títulos de bloco, em "Emitente da NFS-e" e em "Valor Líquido da NFS-e + IBS/CBS".
- **Homologação** (`tpAmb = 2`): "NFS-e SEM VALIDADE JURÍDICA" em 9pt, negrito, vermelho M100/Y100, abaixo do título.
- **Marca d'água** "CANCELADA" ou "SUBSTITUÍDA": diagonal, 50pt ou mais, cinza K35. A origem é **somente** o evento ou o campo manual, nunca `cStat` ou `chSubstda`.
- **Tabelas de códigos** (tpEmit, cStat, finNFSe, opSimpNac, regApTribSN, regEspTrib, tpImunidade, tpSusp, tpBM, tribISSQN, tpRetISSQN, tpRetPisCofins etc.) conferidas contra o XSD oficial vigente e versionadas em `reference/`.
- **Município por código IBGE:** tabela estática com os 5.571 municípios e script de sincronização.

### 8.3 Interpretação documentada

O item 2.2.2 fixa a margem em 0,15–0,20 cm, enquanto o item 2.4.5 posiciona os blocos a 0,30 cm da borda (largura útil de 20,40 cm). **Interpretação adotada:** as coordenadas do item 2.4.5 são a referência, medidas a partir da borda do papel. A borda externa de 1pt é desenhada no limite da área útil. A decisão fica registrada no código e no README do `core`.

### 8.4 Reaproveitamento do `wedigibrasil/notaas-danfse` (MIT)

**Reaproveitado (vendorizado com atribuição):**
- modelo de dados (`types.ts`);
- tabelas de domínio, após conferência;
- tabela e script do IBGE;
- logo em base64;
- lógica de fusão dos dois blocos `IBSCBS`;
- regras de `tpRetPisCofins` e Nota 6.

**Não reaproveitado:** o builder HTML. Motivos:
- layout em fluxo;
- página única não garantida;
- margens e fontes fora da NT.

**Bugs corrigidos em relação à biblioteca original:**
- marca "SUBSTITUÍDA" aplicada por `chSubstda`;
- `cStat = 102` tratado como cancelada;
- destinatário deduzido pela ausência do bloco;
- comparação do item 99 com o código inteiro;
- truncamento das Informações Complementares cortando a linha de Totais;
- ausência da linha de Totais quando não vem no XML.

### 8.5 Rastreabilidade

Cada geração registra:
- `layout_versao` (por exemplo, `danfse-nt008-v1.02`);
- `motor_versao` (versão do `core`).

---

## 9. Segurança e privacidade

- **Leitura do XML:** DTD e entidades externas desligadas (contra XXE); limite de tamanho checado antes da leitura; limite de profundidade; tempo máximo de 10 s por geração.
- **Chaves de API:** formato `dfy_live_<aleatório>`; só o hash SHA-256 é armazenado; revogação imediata; limite de rajada por chave.
- **Autenticação:**
  - Supabase com e-mail e senha, Google e Microsoft;
  - MFA obrigatório para `is_platform_admin`;
  - Turnstile no conversor anônimo e no cadastro.
- **Banco:** RLS em todas as tabelas. A chave de serviço do Supabase existe só no servidor.
- **Logs e Sentry:** nunca contêm XML nem PDF; só hash, código de erro, duração e `X-Request-Id`.
- **Certificados:** trust store ICP-Brasil no pacote, atualizável; validade verificada na data da assinatura.
- **LGPD:**
  - hospedagem em São Paulo;
  - página de privacidade explicando o "processa e descarta";
  - exclusão de conta apaga tudo;
  - IP anônimo só como HMAC;
  - retenção automática.
- **Cabeçalhos HTTP:** CSP, HSTS, X-Content-Type-Options, Referrer-Policy.

---

## 10. Testes

- **Unitários (Vitest) no `core`:**
  - um teste nomeado por regra da NT (Notas 2 a 12, item 99, `tpRetPisCofins = 1`, truncamentos, linha fixa de Totais);
  - formatadores e domínios.
- **Coleção de XMLs de referência:**
  - XMLs reais do mantenedor (produção, homologação e eventos de cancelamento) ficam em `fixtures-private/` (ignorado pelo git);
  - versões **anonimizadas** são versionadas;
  - XMLs sintéticos cobrem casos-limite (todos os campos no máximo, blocos ausentes, exterior/NIF, homologação).
- **Modelo esperado:** para cada XML de referência, o modelo extraído esperado (snapshot).
- **Testes do PDF:**
  - sempre uma página;
  - fontes, tamanhos e posições conferidos via extração de texto;
  - comparação visual (PDF → PNG) contra imagens aprovadas;
  - **referência principal:** os PDFs gerados pela API oficial do ADN (antes de 03/08/2026) para os mesmos XMLs, fornecidos pelo mantenedor.
- **Assinatura:** nota real válida passa; a mesma nota com um único valor alterado resulta em `ASSINATURA_INVALIDA`; idem para eventos.
- **Integração da API:** autenticação, cotas, override, 429 com `Retry-After`, formatos PDF e JSON, mensagens em PT e EN.
- **Ponta a ponta (Playwright):** fluxo anônimo, cadastro, geração logada, histórico e download, chaves de API, administração (limites e override), troca de idioma.

---

## 11. Pontos a confirmar na implementação

1. ~~Nome do campo indicador de destinatário~~ — **confirmado: `indDest`** (presente nos XMLs reais, `IBSCBS/indDest`). Valores exatos a confirmar no XSD.
2. Códigos e estrutura dos eventos de cancelamento e de substituição no leiaute de eventos da NFS-e Nacional. **Pendente:** obter um XML de evento real para `fixtures-private/`.
3. Assinatura da NFS-e: os XMLs reais de produção (leiaute 1.01, `SefinNacional_1.6.0`) trazem **duas** assinaturas, a da DPS pelo emissor (rsa-sha1) e a da NFS-e pelo Sistema Nacional (rsa-sha256). **Validar obrigatoriamente a do Sistema Nacional sobre `infNFSe`.** A política para a assinatura interna da DPS (validar também ou ignorar) fica a confirmar.
4. Versão vigente dos XSDs e dos domínios de código.
