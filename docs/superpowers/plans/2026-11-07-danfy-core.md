# Danfy — Plano 1 de 2: Motor `@danfy/core`

> **Para agentes:** SUB-SKILL OBRIGATÓRIO: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** pacote TypeScript que recebe o XML de uma NFS-e Nacional (e, opcionalmente, um XML de evento), valida estrutura e assinatura e devolve o DANFSe em PDF de página única, conforme a NT-008 v1.02. Inclui um CLI `danfy render`.

**Arquitetura:** pipeline puro em módulos pequenos: `xml` (leitura segura) → `detect` → `validation` (XSD + XMLDSig/ICP-Brasil) → `documents/danfse` (mapeamento para o modelo) → `layout` (especificação de coordenadas + motor de fluxo) → `pdf` (desenhista pdf-lib). Sem rede, banco ou estado. O app web (Plano 2) chama apenas `render()`.

**Stack:** Node 22 LTS, TypeScript (strict, ESM), pnpm workspaces + Turborepo, Vitest, `@xmldom/xmldom`, `xpath`, `xml-crypto`, `xmllint-wasm`, `pdf-lib` + `@pdf-lib/fontkit`, `qrcode`; em testes, `pdfjs-dist`, `@napi-rs/canvas`, `pixelmatch` e `node-forge` (CA de teste).

**Spec:** `docs/superpowers/specs/2026-11-07-danfy-design.md`. Leia as seções 4, 5 (catálogo de erros), 8 (motor) e 10 (testes).

## Restrições globais

- Node `>=22`, TypeScript `strict: true`, módulos ESM, pnpm `>=9`.
- **O XML nunca é gravado em disco, log ou console.** Nenhum `console.log` do conteúdo, nem em erros. Em `detalhes` de erro vão apenas nomes de campo, caminhos e códigos.
- Sem acesso à rede em tempo de execução. Todos os recursos (XSD, IBGE, logo, fontes, trust store) ficam embutidos no pacote.
- PDF sempre em pt-BR. Fonte **Arimo** (Regular e Bold, licença Apache 2.0) para tudo.
- `layoutVersao = "danfse-nt008-v1.02"`. `motorVersao` = `version` do `package.json` do core.
- Códigos de erro, exatamente: `NAO_AUTENTICADO`, `ARQUIVO_GRANDE`, `XML_MALFORMADO`, `TIPO_NAO_SUPORTADO`, `XSD_INVALIDO`, `ASSINATURA_INVALIDA`, `EVENTO_INVALIDO`, `LIMITE_EXCEDIDO`, `ERRO_RENDERIZACAO`, `ERRO_INTERNO`. Os códigos `NAO_AUTENTICADO` e `LIMITE_EXCEDIDO` são usados só no Plano 2, mas o tipo os inclui.
- Tamanho máximo padrão do XML: `1_048_576` bytes (parâmetro de `render`).
- Dinheiro sempre em **centavos inteiros** (`bigint`), nunca `number` em ponto flutuante.
- Datas e horas exibidas no **horário de parede do XML** (o offset `-03:00` é descartado, sem conversão de fuso). O servidor roda em UTC.
- Formato de campo vazio: `"-"` (Nota 12).
- Fixtures reais: `fixtures-private/` na raiz do repositório (ignorada pelo git). Testes que dependem dela usam `describe.skipIf(!hasPrivateFixtures)`.
- Atribuição obrigatória: arquivos derivados de `wedigibrasil/notaas-danfse` (MIT) levam no topo `// Derivado de wedigibrasil/notaas-danfse (MIT) — ver THIRD_PARTY_NOTICES.md`.

## Pontos de atenção na revisão

1. **XML com BOM, `encoding="ISO-8859-1"` ou espaço antes da declaração:** ERPs mandam isso o tempo todo. O esperado é ler normalmente (ISO-8859-1 recusado com `XML_MALFORMADO` e mensagem clara). → Tarefa 2.
2. **Ataque de "signature wrapping":** um `infNFSe` adulterado mais uma assinatura válida apontando para outro elemento com o mesmo `Id`. O esperado é `ASSINATURA_INVALIDA`, porque o elemento assinado tem que ser o mesmo elemento mapeado. → Tarefa 5.
3. **Horário de emissão (`dhProc -03:00`) num servidor UTC:** o DANFSe tem que mostrar `14:47:17`, nunca `17:47:17`. → Tarefa 7.
4. **`xDescServ` com 1300 caracteres, quebras de linha e "palavras" sem espaço** (URLs, códigos): o esperado é página única, sem texto saindo da caixa, com `...` no fim. → Tarefas 12 e 13.
5. **Somas de dinheiro** (Exclusões/Reduções, Contribuições Sociais, Total IBS/CBS) com valores como `0.10 + 0.20`: o esperado é centavos exatos (`R$ 0,30`). → Tarefa 7.

---

## Estrutura de arquivos

```
package.json, pnpm-workspace.yaml, turbo.json, tsconfig.base.json, .nvmrc, THIRD_PARTY_NOTICES.md
packages/core/
  package.json  tsconfig.json  vitest.config.ts  README.md
  src/
    index.ts                       export público: render, DanfyError, tipos
    errors.ts                      DanfyError, ErrorCode, mensagens pt/en
    version.ts                     LAYOUT_VERSAO, MOTOR_VERSAO
    xml/load.ts                    loadXml (segura)
    xml/query.ts                   helpers de navegação com namespace
    detect.ts                      detectDocument
    validation/xsd.ts              validateXsd
    validation/signature.ts        verifySignature
    validation/trust-store.ts      TrustStore, loadIcpBrasilTrustStore
    reference/ibge.ts              getMunicipio (vendorizado)
    reference/domains.ts           tabelas de domínio
    reference/assets.ts            logo, fontes (bytes embutidos)
    reference/xsd/nfse-1.01/*.xsd  XSDs oficiais
    reference/icp-brasil/*.pem     raízes e ACs ICP-Brasil
    reference/fonts/Arimo-*.ttf
    format/money.ts                toCents, fmtMoney, sumCents
    format/text.ts                 fmtCnpj, fmtCpf, fmtDoc, fmtCep, fmtDate, fmtDateTime, fmtPct, truncate, DASH
    documents/danfse/model.ts      DanfseModel (tipos)
    documents/danfse/map-header.ts     identificação + cabeçalho
    documents/danfse/map-parties.ts    prestador, tomador, destinatário, intermediário
    documents/danfse/map-taxes.ts      serviço, ISSQN, federal, IBS/CBS, totais
    documents/danfse/map-info.ts       informações complementares
    documents/danfse/map.ts            mapDanfse (orquestra os map-*)
    documents/danfse/event.ts          parseEvento
    layout/spec.ts                 tipos LayoutSpec, FieldSpec, BlockSpec
    layout/danfse-nt008-v1.02.ts   transcrição do item 2.4.5
    layout/flow.ts                 computeLayout (supressões, redistribuição)
    layout/fit.ts                  fitText
    pdf/draw.ts                    drawDanfse
    render.ts                      render (orquestrador)
    cli.ts                         bin "danfy"
  test/
    helpers/fixtures.ts            hasPrivateFixtures, privateFixture, anonFixture
    helpers/nfse-builder.ts        buildNfseXml(overrides) — XML sintético
    helpers/test-ca.ts             createTestCa, signXml (node-forge + xml-crypto)
    helpers/pdf-text.ts            extractPdfText, renderPdfToPng
    fixtures/anon/                 XMLs anonimizados (versionados)
    golden/                        PNGs aprovados
    *.test.ts                      um arquivo por módulo
  scripts/anonymize-fixture.ts     gera test/fixtures/anon a partir de fixtures-private
  scripts/visual-report.ts         compara nosso PDF com o PDF oficial e gera relatório HTML
```

---

### Tarefa 1: Monorepo, pacote core e helpers de fixture

**Arquivos:**
- Criar: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `.nvmrc` (`22`), `packages/core/{package.json,tsconfig.json,vitest.config.ts}`, `packages/core/src/index.ts`, `packages/core/src/version.ts`, `packages/core/test/helpers/fixtures.ts`
- Testar: `packages/core/test/fixtures.test.ts`

**Interfaces:**
- Produz:
  - `hasPrivateFixtures: boolean`;
  - `privateFixture(name: string): string`, que lê de `<repo>/fixtures-private/` (UTF-8);
  - `listPrivateNfse(): { xml: string; officialPdf?: Uint8Array; name: string; chave: string; evento?: string }[]`, com todos os `*.xml` de raiz `<NFSe`. O PDF oficial é aquele cujo nome contém **a chave (50 dígitos) ou os dígitos do `Id` da DPS** (`infDPS Id="DPS<42 dígitos>"`). As NFS-e de homologação estão nomeadas pelo Id da DPS. `evento` é o conteúdo do `*.xml` de raiz `<evento` cujo `<chNFSe>` é igual à chave;
  - `anonFixture(name): string`;
  - `LAYOUT_VERSAO`, `MOTOR_VERSAO`.
- Scripts na raiz: `pnpm test` (turbo → vitest), `pnpm typecheck`, `pnpm lint`.

- [ ] **Passo 1:** Escrever o teste `fixtures.test.ts`:
  - `LAYOUT_VERSAO === "danfse-nt008-v1.02"`;
  - `MOTOR_VERSAO` igual ao `version` do `package.json`;
  - em `describe.skipIf(!hasPrivateFixtures)`:
    - `listPrivateNfse().length >= 4` (2 de produção e 2 de homologação);
    - cada item com `officialPdf` definido;
    - exatamente 1 item com `evento` definido (o cancelamento da nota de homologação 2376).
- [ ] **Passo 2:** `pnpm test` → falha (módulos inexistentes).
- [ ] **Passo 3:** Criar o scaffold e implementar os helpers. A raiz do repositório é encontrada subindo diretórios até achar `pnpm-workspace.yaml`. A associação XML↔PDF é feita pela chave extraída do `Id="NFS<chave>"`.
- [ ] **Passo 4:** `pnpm test` → PASS. `pnpm typecheck` → sem erros.
- [ ] **Passo 5:** Commit: `chore: monorepo e pacote @danfy/core`.

### Tarefa 2: Erros tipados e leitura segura do XML

**Arquivos:**
- Criar: `src/errors.ts`, `src/xml/load.ts`, `src/xml/query.ts`
- Testar: `test/errors.test.ts`, `test/xml-load.test.ts`

**Interfaces:**
- Produz:
  - `type ErrorCode` (os 10 códigos);
  - `class DanfyError extends Error { codigo: ErrorCode; detalhes: Record<string, unknown>; httpStatus: number }`;
  - `mensagem(codigo: ErrorCode, locale: 'pt-BR' | 'en', detalhes?): string`;
  - `loadXml(xml: string | Uint8Array, opts: { maxBytes: number }): Document` (DOM do `@xmldom/xmldom`);
  - em `query.ts`, `NFSE_NS = "http://www.sped.fazenda.gov.br/nfse"`, `q(ctx: Node, path: string): Element | null` e `text(ctx: Node, path: string): string | undefined`. O `path` é relativo e separado por `/` (por exemplo, `"DPS/infDPS/prest/CNPJ"`), sempre no namespace NFS-e.
- `httpStatus` por código:
  - 401: `NAO_AUTENTICADO`
  - 413: `ARQUIVO_GRANDE`
  - 422: `XML_MALFORMADO`, `TIPO_NAO_SUPORTADO`, `XSD_INVALIDO`, `ASSINATURA_INVALIDA`, `EVENTO_INVALIDO`
  - 429: `LIMITE_EXCEDIDO`
  - 500: `ERRO_RENDERIZACAO`, `ERRO_INTERNO`

- [ ] **Passo 1:** Escrever os testes:
  - `mensagem` existe e não é vazia para cada código nos dois idiomas;
  - `new DanfyError('ASSINATURA_INVALIDA').httpStatus === 422`;
  - `loadXml`:
    - XML com 1_048_577 bytes → `ARQUIVO_GRANDE`;
    - `"<a>"` → `XML_MALFORMADO`;
    - XML com `<!DOCTYPE` ou `<!ENTITY` → `XML_MALFORMADO` com `detalhes.motivo === "DTD"`;
    - XML com BOM UTF-8 e espaços antes de `<?xml` → carrega;
    - `encoding="ISO-8859-1"` → `XML_MALFORMADO` com `detalhes.motivo === "ENCODING"`;
    - `Uint8Array` UTF-8 → carrega.
  - `text(doc, ...)` encontra elementos no namespace NFS-e e `q` devolve `null` para caminho inexistente.
- [ ] **Passo 2:** Rodar os testes → FAIL.
- [ ] **Passo 3:** Implementar. Abordagem:
  - checar o tamanho em bytes antes de tudo;
  - remover o BOM e espaços iniciais;
  - rejeitar `<!DOCTYPE` por regex antes de carregar;
  - usar `DOMParser` com `onError` que lança `XML_MALFORMADO`;
  - as mensagens nunca incluem trechos do XML.
- [ ] **Passo 4:** Rodar os testes → PASS.
- [ ] **Passo 5:** Commit: `feat(core): erros tipados e leitura segura de XML`.

### Tarefa 3: Detecção do tipo de documento

**Arquivos:**
- Criar: `src/detect.ts`
- Testar: `test/detect.test.ts`

**Interfaces:**
- Consome: `loadXml`, `q`.
- Produz: `detectDocument(doc: Document): { tipo: 'nfse'; infNFSe: Element; chave: string }`. A `chave` é o `Id` sem `"NFS"`, com 50 dígitos.

- [ ] **Passo 1:** Escrever os testes:
  - raiz `NFSe` com `infNFSe Id="NFS"+50 dígitos` → `tipo 'nfse'` e `chave` com 50 dígitos;
  - raiz `DPS` → `TIPO_NAO_SUPORTADO` com `detalhes.motivo === "DPS"`;
  - raiz `nfeProc` ou `NFe` (namespace `http://www.portalfiscal.inf.br/nfe`) → `detalhes.motivo === "NFE55"`;
  - outra raiz → `detalhes.motivo === "DESCONHECIDO"`;
  - `Id` fora do padrão → `XSD_INVALIDO` com `detalhes.campo === "infNFSe/@Id"`;
  - nas fixtures privadas, os 2 XMLs `-procNFSe` → `nfse` e as 2 DPS de homologação → `motivo DPS`.
- [ ] **Passo 2:** FAIL → **Passo 3:** implementar → **Passo 4:** PASS.
- [ ] **Passo 5:** Commit: `feat(core): detecção de NFS-e, DPS e NF-e`.

### Tarefa 4: Validação contra o XSD oficial

**Arquivos:**
- Criar: `src/validation/xsd.ts`, `src/reference/xsd/nfse-1.01/*.xsd`
- Testar: `test/xsd.test.ts`

**Interfaces:**
- Produz: `validateXsd(xml: string, schema: 'nfse-1.01' | 'evento-1.01'): Promise<void>`. Lança `XSD_INVALIDO` com `detalhes.erros: { campo: string; linha: number }[]` (no máximo 10, sem trechos de valor).

- [ ] **Passo 1:** Baixar o pacote oficial de esquemas da NFS-e Nacional, leiaute 1.01 (NFS-e, DPS, eventos e tipos), no portal `https://www.gov.br/nfse` → Documentação técnica → Esquemas XSD. Salvar em `src/reference/xsd/nfse-1.01/` com um `README.md` registrando URL e data. Neste passo, **anotar no README**:
  - os valores do domínio `indDest`;
  - os códigos de evento de cancelamento e de cancelamento por substituição. **`e101101` (cancelamento) já está confirmado pela fixture real.** O código de substituição esperado é `e105102`; confirmar no XSD de eventos.

  Se os valores diferirem do esperado, ajustar as Tarefas 8 e 9.
- [ ] **Passo 2:** Escrever os testes:
  - os 2 XMLs `-procNFSe` privados passam;
  - XML sintético sem `nNFSe` → `XSD_INVALIDO` com `detalhes.erros[0].campo` contendo `nNFSe`;
  - a mensagem de erro não contém nenhum valor de texto do XML.
- [ ] **Passo 3:** FAIL → **Passo 4:** implementar com `xmllint-wasm`, carregando o XSD principal e os incluídos a partir dos arquivos embutidos → **Passo 5:** PASS.
- [ ] **Passo 6:** Commit: `feat(core): validação XSD da NFS-e 1.01`.

### Tarefa 5: Assinatura XMLDSig e cadeia ICP-Brasil

**Arquivos:**
- Criar: `src/validation/signature.ts`, `src/validation/trust-store.ts`, `src/reference/icp-brasil/*.pem`, `test/helpers/test-ca.ts`
- Testar: `test/signature.test.ts`

**Interfaces:**
- Produz:
  - `interface TrustStore { roots: X509Certificate[]; intermediates: X509Certificate[] }`;
  - `loadIcpBrasilTrustStore(): TrustStore`;
  - `verifySignature(doc: Document, target: Element, store: TrustStore, opts: { at: Date }): void`, que lança `ASSINATURA_INVALIDA` com `detalhes.motivo` igual a `'AUSENTE' | 'REFERENCIA' | 'DIGEST' | 'ASSINATURA' | 'CADEIA' | 'VALIDADE'`;
  - no helper de teste, `createTestCa(): { store: TrustStore; signXml(xml: string, refId: string): string }`.
- Regra: procurar a `Signature` que é **irmã de `target`**. A `Reference URI` tem que ser `#` + `target@Id`, e o elemento resolvido pelo `xml-crypto` tem que ser **o próprio `target`** (anti-wrapping). Aceitar `rsa-sha256` e `rsa-sha1`, `exc-c14n` (com e sem comentários) e `c14n`. Para a NFS-e, `target` é o `infNFSe` e `opts.at` é o `dhProc`. A assinatura interna da DPS não é validada na v1 (spec, item 11.3).

- [ ] **Passo 1:** Baixar de `https://www.gov.br/iti` (repositório de ACs ICP-Brasil) as raízes v5 a v10 e o pacote compactado de ACs intermediárias. Converter para PEM em `src/reference/icp-brasil/`, com um `README.md` registrando URL e data. O `KeyInfo` das NFS-e reais traz só o certificado final, por isso as intermediárias precisam estar embutidas.
- [ ] **Passo 2:** Escrever os testes:
  - (privado) os 2 XMLs reais passam com `loadIcpBrasilTrustStore()`;
  - (privado) o mesmo XML com o valor de `<vLiq>` trocado → `motivo DIGEST`;
  - sem `<Signature>` → `AUSENTE`;
  - assinado pela CA de teste e verificado com o trust store ICP → `CADEIA`;
  - assinado e verificado pela CA de teste → passa;
  - **wrapping:** um segundo `infNFSe` adulterado com o mesmo `Id`, injetado em outro ponto, com o `target` apontando para o adulterado → `REFERENCIA`;
  - certificado da CA de teste expirado antes de `opts.at` → `VALIDADE`.
- [ ] **Passo 3:** FAIL → **Passo 4:** implementar (cadeia: `X509Certificate.verify(issuer.publicKey)` subindo até uma raiz; validade com `validFrom` e `validTo` contra `opts.at`) → **Passo 5:** PASS.
- [ ] **Passo 6:** Commit: `feat(core): verificação de assinatura com cadeia ICP-Brasil`.

### Tarefa 6: Dados de referência (IBGE, domínios, logo, fontes)

**Arquivos:**
- Criar: `src/reference/ibge.ts` (vendorizado), `src/reference/domains.ts`, `src/reference/assets.ts`, `src/reference/fonts/Arimo-Regular.ttf`, `src/reference/fonts/Arimo-Bold.ttf`, `THIRD_PARTY_NOTICES.md`
- Testar: `test/reference.test.ts`

**Interfaces:**
- Produz:
  - `getMunicipio(cMun: string): { nome: string; uf: string } | undefined`;
  - `ufFromCMun(cMun: string): string`;
  - `domain(nome: DomainName, codigo: string): string | undefined`, com `DomainName` igual a `'tpEmit' | 'cStat' | 'finNFSe' | 'opSimpNac' | 'regApTribSN' | 'regEspTrib' | 'tpImunidade' | 'tpSusp' | 'tpBM' | 'tribISSQN' | 'tpRetISSQN' | 'tpRetPisCofins' | 'ambGer' | 'tpAmb'`;
  - `LOGO_NFSE_PNG: Uint8Array`, `ARIMO_REGULAR: Uint8Array`, `ARIMO_BOLD: Uint8Array`.
- Os valores dos domínios vêm do XSD baixado na Tarefa 4. O `parser.ts` do notaas é só o ponto de partida. **`cStat` não tem nenhum mapeamento para "cancelada".**

- [ ] **Passo 1:** Escrever os testes:
  - `getMunicipio('3550308')` → `{ nome: 'SÃO PAULO', uf: 'SP' }`;
  - `getMunicipio('5300108').uf === 'DF'`;
  - `ufFromCMun('4106902') === 'PR'`;
  - `domain('tpEmit','1') === 'Prestador'`;
  - `domain('tpRetPisCofins','1') === 'PIS/COFINS Retidos'`;
  - cada `DomainName` tem pelo menos 1 entrada, e todos os códigos do XSD estão presentes (teste que lê as enumerações do XSD embutido e compara com as chaves de cada domínio);
  - as fontes começam com a assinatura TTF `00 01 00 00`.
- [ ] **Passo 2:** FAIL → **Passo 3:** implementar.
  - Vendorizar `ibge-cities.ts` e o logo do notaas, com atribuição.
  - Baixar Arimo do repositório Google Fonts (`ofl/arimo` ou `apache/arimo`) e registrar a licença em `THIRD_PARTY_NOTICES.md`, junto com a MIT do notaas.

  → **Passo 4:** PASS.
- [ ] **Passo 5:** Commit: `feat(core): tabelas de referência, logo e fontes`.

### Tarefa 7: Formatadores

**Arquivos:**
- Criar: `src/format/money.ts`, `src/format/text.ts`
- Testar: `test/format.test.ts`

**Interfaces:**
- Produz:
  - `DASH = "-"`;
  - `toCents(v: string | undefined): bigint | undefined`, que aceita `"877.00"`, `"0.1"` e `"21"`, sem passar por `Number`;
  - `sumCents(...v: (bigint | undefined)[]): bigint | undefined`, que devolve `undefined` se todos forem `undefined`;
  - `fmtMoney(c: bigint | undefined): string` → `"R$ 1.234,56"` (espaço normal U+0020) ou `DASH`;
  - `fmtPct(v: string | undefined): string` → `"2,50%"` (de 2 a 4 casas, sem zeros à direita além de 2) ou `DASH`;
  - `fmtCnpj`, `fmtCpf`, `fmtDoc(el: Element | null)` (CNPJ, CPF ou NIF), `fmtCep`, `fmtDate("2026-10-23") → "23/10/2026"`, `fmtDateTime("2026-10-23T14:47:17-03:00") → "23/10/2026 14:47:17"`;
  - `truncate(s: string, max: number): string`, que corta em `max - 3` e acrescenta `"..."`. `DASH` fica intacto.

- [ ] **Passo 1:** Escrever os testes com exatamente esses exemplos e mais:
  - `fmtMoney(sumCents(toCents('0.10'), toCents('0.20'))) === 'R$ 0,30'`;
  - `fmtMoney(0n) === 'R$ 0,00'`;
  - `fmtMoney(undefined) === '-'`;
  - `fmtDateTime` sem depender do fuso: rodar o teste com `process.env.TZ = 'UTC'` e com `'Asia/Tokyo'`, mesmo resultado;
  - `truncate('a'.repeat(80), 77)` com tamanho 77 terminando em `...`.
- [ ] **Passo 2:** FAIL → **Passo 3:** implementar (datas por regex sobre a string, sem `Date`) → **Passo 4:** PASS.
- [ ] **Passo 5:** Commit: `feat(core): formatadores com centavos exatos`.

### Tarefa 8: Modelo e mapeamento NT-008

**Arquivos:**
- Criar: `src/documents/danfse/model.ts`, `map-header.ts`, `map-parties.ts`, `map-taxes.ts`, `map-info.ts`, `map.ts`, `test/helpers/nfse-builder.ts`
- Testar: `test/map-header.test.ts`, `test/map-parties.test.ts`, `test/map-taxes.test.ts`, `test/map-info.test.ts`, `test/map-official.test.ts`

**Interfaces:**
- Consome: `text`, `q`, formatadores e domínios.
- Produz `mapDanfse(infNFSe: Element): DanfseModel`. O `DanfseModel` parte do `types.ts` do notaas, com estas mudanças:
  - **removidos:** `qrCodeDataUri`, `cancelada`, `substituida`, `destinatarioIgualTomador`;
  - **adicionados:**
    - `qrUrl: string`;
    - `destinatarioModo: 'informado' | 'proprio_tomador' | 'nao_identificado'`;
    - `exibirMunicipioCabecalho: boolean`;
    - `totaisAproximados: string` (linha fixa, separada de `infoCompl`);
    - `homologacao: boolean`;
    - `metadados: DocumentoMetadados`.
  - **`DocumentoMetadados`:** `{ chave, numero, competencia (ISO), prestadorDoc, prestadorNome, tomadorDoc?, tomadorNome?, valorLiquidoCentavos?: bigint, tpAmb: 1 | 2 }`.
  - Todos os campos de exibição são `string` já formatados e truncados.
- `buildNfseXml(o?: Partial<NfseFixtureOpts>): string` gera uma NFS-e sintética válida no XSD, com estrutura igual à das fixtures reais (dois blocos `IBSCBS`, `emit` com `enderNac`, `toma/end/endNac` e `xLgr` em `end`) e opções para cada regra abaixo.

- [ ] **Passo 1:** Escrever os testes. Um `it` por regra, com o nome da regra:
  - **Cabeçalho:**
    - `municipio = "Município: <xLocEmi> / <UF>"`;
    - `exibirMunicipioCabecalho = false` quando `cTribNac` começa com `"99"` (por exemplo, `"990101"`) e `true` para `"140101"`;
    - `ambGer` e `tpAmb` como descrições;
    - `homologacao` quando `tpAmb = 2`.
  - **Identificação:**
    - chave sem `"NFS"`;
    - `dCompet` `DD/MM/AAAA`;
    - `dhProc` e `dhEmi` com o horário de parede;
    - `tpEmit`, `cStat` e `finNFSe` como descrições, truncadas em 40 (37 + `...`);
    - `qrUrl === "https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=" + chave`.
  - **Pessoas:**
    - prestador usa `emit` quando `DPS/prest` só tem CNPJ;
    - endereço = `xLgr, nro, xCpl, xBairro` (truncado em 80);
    - `municipioUf` pelo IBGE;
    - `ibgeCep` = `"nnnnnnn / nn.nnn-nnn"`;
    - exterior (`endExt`) → `xCidade` e `cEndPost`;
    - NIF.
  - **Destinatário (Notas 2 e 3):**
    - `indDest=0` → `proprio_tomador`;
    - `indDest=1` com `dest` → `informado`;
    - `indDest=1` sem `dest` → `nao_identificado`;
    - sem `toma` → tomador `null`.
  - **Serviço:**
    - `codTrib` = `"14.01.01 / <cTribMun|->"`;
    - `descCodTrib` usa `xTribMun` quando existe e, senão, `xTribNac` (170);
    - `xDescServ` (1300);
    - `localPrestacao` = `"<xLocPrestacao> / <UF> / BR"`.
  - **ISSQN (Nota 4):** `issqnNaoSujeito` quando `tribISSQN` = 4 **ou** o grupo `tribMun` não existe.
  - **Federal (Nota 6):**
    - com `tpRetPisCofins = 1`: `vRetCSLL` = soma de CSLL + PIS + COFINS, e `vPis` = `vCofins` = `"R$ 0,00"`;
    - com outros valores, cada campo com o próprio valor;
    - `exibirPisCofins` false para competência `2027-01-01`.
  - **IBS/CBS:**
    - `exclRedBC` = soma de `vDescIncond`, `vCalcReeRepRes`, `vISSQN`, `vPis` e `vCofins`;
    - `totIbsCbs` = `vIBSTot` + `vCBS`;
    - `indOpLocal` = `"cIndOp / cLocalidadeIncid / xLocalidadeIncid / UF"`.
  - **Nota 12:** campo ausente → `"-"`; campo presente com `0.00` → `"R$ 0,00"`.
  - **Informações Complementares:**
    - ordem e prefixos exatos (`Inf. Cont.:`, `NFS-e Subst.:`, `Doc. Ref.:`, `Cod. Obra:`, `Insc. Imob.:`, `Cod. Evt.:`, `Doc. Tec.:`, `Núm. Ped.:`, `Item Ped.:`, `Inf. A. T. Mun.:`), separados por `" | "`;
    - truncamento só em `infoCompl` (1997 + `...`);
    - `totaisAproximados` = `"Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012: Federais: R$ 79,xx ; Estaduais: R$ 0,00 ; Municipais: R$ 21,xx"`, **e, quando o XML não traz `totTrib`, os três valores saem como `"-"` mas a linha existe**.
  - **`map-official.test.ts`** (privado): para cada `listPrivateNfse()`, extrair o texto do PDF oficial com `extractPdfText` (normalizando espaços e caixa). Cada valor do modelo diferente de `"-"`, exceto descrições de domínio e `infoCompl`, tem que aparecer no texto oficial. Os campos divergentes são listados na mensagem de falha.
- [ ] **Passo 2:** FAIL.
- [ ] **Passo 3:** Implementar os `map-*` (cada um recebe `infNFSe` e devolve sua fatia do modelo). O `map.ts` junta as fatias. Os dois blocos `IBSCBS` (em `infNFSe` e em `DPS/infDPS`) são lidos de seus caminhos próprios, sem fusão por spread.
- [ ] **Passo 4:** PASS, incluindo `map-official` com as fixtures reais. Se algum campo divergir do PDF oficial, investigar antes de ajustar: o PDF oficial é a referência, salvo conflito explícito com a NT (registrar em `README.md` do core).
- [ ] **Passo 5:** Commit: `feat(core): mapeamento do DANFSe conforme NT-008`.

### Tarefa 9: Evento de cancelamento ou substituição

**Arquivos:**
- Criar: `src/documents/danfse/event.ts`
- Testar: `test/event.test.ts`

**Interfaces:**
- Consome: `loadXml`, `validateXsd(…, 'evento-1.01')`, `verifySignature`.
- Produz: `parseEvento(xml: string, chaveNota: string, store: TrustStore, opts: { maxBytes: number }): Promise<'cancelada' | 'substituida'>`.
- Erros (todos `EVENTO_INVALIDO`, com `detalhes.motivo`):
  - `'MALFORMADO'`;
  - `'XSD'`;
  - `'ASSINATURA'`;
  - `'CHAVE_DIVERGENTE'`;
  - `'TIPO'`: evento que não é cancelamento nem substituição.
- Mapeamento: código de cancelamento → `cancelada`; cancelamento por substituição → `substituida` (códigos confirmados na Tarefa 4, Passo 1).

- [ ] **Passo 1:** Escrever os testes com eventos sintéticos assinados pela CA de teste:
  - cancelamento → `'cancelada'`;
  - substituição → `'substituida'`;
  - chave de outra nota → `CHAVE_DIVERGENTE`;
  - assinatura adulterada → `ASSINATURA`;
  - outro tipo de evento → `TIPO`;
  - (privado) o evento real de cancelamento (`e101101`, raiz `<evento>`, assinado) com a chave da nota 2376 → `'cancelada'` com o trust store ICP;
  - (privado) o mesmo evento com a chave de outra fixture → `CHAVE_DIVERGENTE`.
  - A substituição é testada só com evento sintético. Não há fixture real de substituição; o caso fica pendente até o mantenedor obter uma.
- [ ] **Passo 2:** FAIL → **Passo 3:** implementar → **Passo 4:** PASS.
- [ ] **Passo 5:** Commit: `feat(core): leitura e validação de eventos`.

### Tarefa 10: Especificação do layout (transcrição do item 2.4.5)

**Arquivos:**
- Criar: `src/layout/spec.ts`, `src/layout/danfse-nt008-v1.02.ts`
- Testar: `test/layout-spec.test.ts`

**Interfaces:**
- Produz:
  - `interface FieldSpec { id: string; value: (m: DanfseModel) => string; label: string | null; x: number; y: number; w: number; h: number; maxChars?: number; labelStyle: 'ident' | 'campo'; shaded?: boolean; wrap?: boolean }` (em cm);
  - `interface BlockSpec { id: BlockId; title: string | null; y: number; h: number; fields: FieldSpec[]; rows: number[][]; suppressible?: 'nota2' | 'nota3' | 'nota4' | 'nota5-row' | 'canhoto' | 'nota6-row'; growable?: boolean }`;
  - `DANFSE_NT008_V102: { page: { w: 21.0; h: 29.7 }; area: { x: 0.30; y: 0.30; w: 20.40 }; blocks: BlockSpec[] }`;
  - `BlockId` = `'cabecalho' | 'identificacao' | 'prestador' | 'tomador' | 'destinatario' | 'intermediario' | 'servico' | 'issqn' | 'federal' | 'ibscbs' | 'totais' | 'infoCompl' | 'canhoto'`.
- `rows` agrupa os índices de `fields` por linha visual, para a Nota 5 e a Nota 6.
- `growable: true` apenas para os campos `xDescServ` (bloco `servico`) e `infoCompl`.
- Rótulos copiados **exatamente** do Anexo I (por exemplo, `"Indicador Municipal (Inscrição)"`, `"Código IBGE / CEP"`, `"Valor Líquido da NFS-e + IBS/CBS"`).

- [ ] **Passo 1:** Escrever os testes:
  - campos com valores da NT:
    - `chaveAcesso` = `{x:0.30, y:1.48, w:15.30, h:0.77}`;
    - `nNFSe` = `{x:0.30, y:2.27, w:5.09, h:0.67}`;
    - QR = `{x:17.48, y:1.67, w:1.52, h:1.52}`;
    - `vTotNF` = `{x:15.62, y:21.59, w:5.09, h:0.67, shaded:true}`;
    - `tpEmit` com `shaded:true`;
    - canhoto `y = 28.10`;
  - todo campo dentro da área (`x >= 0.30`, `x + w <= 20.71`);
  - nenhum par de campos da mesma linha se sobrepõe (tolerância de 0,02 cm);
  - os blocos estão em ordem crescente de `y`;
  - cada bloco com `suppressible` correto, conforme as Notas.
- [ ] **Passo 2:** FAIL → **Passo 3:** transcrever as tabelas das páginas 16 a 21 da NT anexada à spec → **Passo 4:** PASS.
- [ ] **Passo 5:** Commit: `feat(core): especificação de layout NT-008 v1.02`.

### Tarefa 11: Motor de fluxo (supressões e redistribuição)

**Arquivos:**
- Criar: `src/layout/flow.ts`
- Testar: `test/flow.test.ts`

**Interfaces:**
- Consome: `DANFSE_NT008_V102`, `DanfseModel`.
- Produz `computeLayout(model: DanfseModel, opts: { canhoto: boolean }): PlacedPage`, em que:
  - `PlacedPage = { blocks: PlacedBlock[] }`;
  - `PlacedBlock = { id: BlockId; y: number; h: number; mode: 'normal' | 'suprimido'; texto?: string; fields: PlacedField[] }`;
  - `PlacedField = FieldSpec & { value: string }`, já com o `y` final.
- Regras:
  - blocos das Notas 2, 3 e 4 suprimidos viram uma linha de `h = 0.32` com o texto oficial exato da spec, item 2.3;
  - linhas da Nota 5 com todos os valores `"-"` são removidas;
  - a linha da Nota 6 é removida quando `!exibirPisCofins`;
  - canhoto desligado → bloco removido;
  - **a altura liberada vai para `xDescServ` (metade) e `infoCompl` (metade)**;
  - os blocos seguintes sobem (o `y` é recalculado em cascata);
  - o fim do último bloco é sempre `<= 29.40` (29,7 − 0,30).

- [ ] **Passo 1:** Escrever os testes:
  - modelo completo com canhoto → posições iguais à especificação;
  - sem tomador, destinatário e intermediário → 3 linhas de 0.32 com os textos exatos, e `xDescServ.h + infoCompl.h` aumentado exatamente pela redução;
  - `proprio_tomador` → texto `"O DESTINATÁRIO É O PRÓPRIO TOMADOR/ADQUIRENTE DA OPERAÇÃO"`;
  - `issqnNaoSujeito` → `"TRIBUTAÇÃO MUNICIPAL (ISSQN) - OPERAÇÃO NÃO SUJEITA AO ISSQN"`;
  - para toda combinação de (Nota 2 × 3 tipos, Nota 4, Nota 5, Nota 6, canhoto): o último bloco termina em `<= 29.40` e não há sobreposição entre blocos.
- [ ] **Passo 2:** FAIL → **Passo 3:** implementar → **Passo 4:** PASS.
- [ ] **Passo 5:** Commit: `feat(core): motor de fluxo com supressões da NT-008`.

### Tarefa 12: Encaixe de texto

**Arquivos:**
- Criar: `src/layout/fit.ts`
- Testar: `test/fit.test.ts`

**Interfaces:**
- Produz:
  - `fitText(text: string, opts: { font: PDFFont; sizePt: number; widthCm: number; heightCm: number; lineHeight: number; maxChars?: number }): { lines: string[]; truncated: boolean }`;
  - `FONT_MIN = { conteudo: 7, rotulo: 6, titulo: 7, ident: 7, cabecalho: 9 }`. O `sizePt` nunca é menor que o mínimo; quem chama passa o tamanho da NT.
- Regras:
  1. aplica `maxChars` (truncate);
  2. quebra por palavra, e palavras maiores que a largura são quebradas por caractere;
  3. respeita `\n` do texto;
  4. se as linhas não couberem em `heightCm`, a última linha visível termina em `"..."`, encaixada na largura.

- [ ] **Passo 1:** Escrever os testes (fonte Arimo embutida num `PDFDocument` de teste):
  - texto curto → 1 linha, sem truncar;
  - 1300 caracteres numa caixa de 20,40 × 0,63 cm a 7pt → `truncated` com a última linha terminando em `...`;
  - uma URL de 300 caracteres sem espaço → quebrada e nenhuma linha mais larga que a caixa (medida com `font.widthOfTextAtSize`);
  - `"a\nb"` → 2 linhas;
  - lançar erro se `sizePt` for menor que 6.
- [ ] **Passo 2:** FAIL → **Passo 3:** implementar → **Passo 4:** PASS.
- [ ] **Passo 5:** Commit: `feat(core): quebra e truncamento de texto por métrica real`.

### Tarefa 13: Desenhista do PDF

**Arquivos:**
- Criar: `src/pdf/draw.ts`, `test/helpers/pdf-text.ts`
- Testar: `test/draw.test.ts`

**Interfaces:**
- Consome: `PlacedPage`, `DanfseModel`, `fitText`, assets.
- Produz `drawDanfse(page: PlacedPage, model: DanfseModel, situacao: 'normal' | 'cancelada' | 'substituida'): Promise<Uint8Array>`.
- Helpers de teste:
  - `extractPdfText(pdf: Uint8Array): Promise<{ text: string; items: { str: string; fontName: string; size: number; x: number; y: number; color?: number[] }[] }>`;
  - `renderPdfToPng(pdf, dpi = 150): Promise<Buffer>`.
- Valores fixos da NT:
  - A4 de 595.28 × 841.89 pt;
  - borda de 1pt em volta da área;
  - divisórias de 0,5pt;
  - cinza 5% = `rgb(0.95, 0.95, 0.95)` no cabeçalho, nos títulos de bloco, em `tpEmit` e em `vTotNF`;
  - texto `rgb(0, 0, 0)`;
  - cabeçalho:
    - logo dentro de `{x:0.49, y:0.44, w:4.00, h:0.85}`;
    - `"DANFSe v2.0"` e `"Documento Auxiliar da NFS-e"` em Arimo Bold 9pt, centralizados no quadro `{x:5.41, w:10.19}`;
    - município em 8pt; ambiente gerador e tipo de ambiente em 6pt;
  - homologação: `"NFS-e SEM VALIDADE JURÍDICA"` em Bold 9pt `rgb(1, 0, 0)`, abaixo do título;
  - QR (`qrcode`, nível M, margem 0) desenhado como vetor ou PNG em 1,52 cm, com o texto de 3 linhas em 6pt abaixo:

    > A autenticidade desta NFS-e pode ser verificada pela leitura deste código QR ou pela consulta da chave de acesso no portal nacional da NFS-e

  - marca d'água `"CANCELADA"` ou `"SUBSTITUÍDA"`: Arimo Regular 60pt, cinza `rgb(0.65, 0.65, 0.65)` (K35), rotação de 45°, centrada na página, desenhada por último;
  - rótulos: 6pt Bold, com a primeira letra de cada palavra maiúscula (como na especificação); identificação em 7pt Bold caixa alta; títulos de bloco em 7pt Bold caixa alta; conteúdo em 7pt Regular.

- [ ] **Passo 1:** Escrever os testes sobre o modelo de `buildNfseXml()`:
  - `getPageCount() === 1` e tamanho A4;
  - os itens de texto usam só fontes Arimo;
  - nenhum item com `size < 6`;
  - itens de conteúdo com `size >= 7`;
  - o texto contém `"DANFSe v2.0"`, `"CHAVE DE ACESSO DA NFS-E"` e a chave;
  - com `tpAmb = 2` existe o item `"NFS-e SEM VALIDADE JURÍDICA"` com cor vermelha;
  - com `situacao = 'cancelada'` existe o item `"CANCELADA"` com `size >= 50`;
  - sem `"CANCELADA"` nem `"SUBSTITUÍDA"` quando `situacao = 'normal'`;
  - **pior caso:** todos os campos no `maxChars`, `xDescServ` com 1300 caracteres incluindo uma URL longa, `infoCompl` com 2000 caracteres e canhoto ligado → 1 página e nenhum item de texto fora da área útil (x entre 0,30 e 20,70 cm; y entre 0,30 e 29,40 cm).
- [ ] **Passo 2:** FAIL → **Passo 3:** implementar → **Passo 4:** PASS.
- [ ] **Passo 5:** Commit: `feat(core): desenho do DANFSe em PDF`.

### Tarefa 14: Orquestrador `render()` e API pública do pacote

**Arquivos:**
- Criar: `src/render.ts`, `src/testing.ts` (exportado como `@danfy/core/testing`)
- Modificar: `src/index.ts`
- Testar: `test/render.test.ts`

**Interfaces:**
- Produz:
  - `render(input: { xml: string | Uint8Array; eventoXml?: string | Uint8Array; options?: { situacao?: 'normal' | 'cancelada' | 'substituida'; canhoto?: boolean; maxBytes?: number; locale?: 'pt-BR' | 'en' } }, deps?: { trustStore?: TrustStore; now?: () => Date }): Promise<RenderResult>`;
  - `RenderResult = { pdf: Uint8Array; metadados: DocumentoMetadados; situacao: 'normal' | 'cancelada' | 'substituida'; situacaoOrigem: 'evento' | 'manual' | null; xmlSha256: string; layoutVersao: string; motorVersao: string; duracaoMs: number; avisos: string[] }`;
  - de `@danfy/core/testing`, `renderSemAssinatura(...)`, idêntico mas sem a etapa de assinatura (apenas para fixtures anonimizadas). **Não exportado em `index.ts`.**
- Ordem: `loadXml` → `detectDocument` → `validateXsd` → `verifySignature(infNFSe, at = dhProc)` → evento (se houver) → `mapDanfse` → `computeLayout` → `drawDanfse`.
- Situação: se houver evento, ele prevalece (`situacaoOrigem = 'evento'`); senão vale a opção manual diferente de `'normal'` (`'manual'`); senão `normal` e `null`. Se o evento e a opção manual divergirem, vale o evento, com o aviso `"SITUACAO_MANUAL_IGNORADA"`.
- `canhoto` padrão é `false`. `maxBytes` padrão é `1_048_576`.
- Qualquer exceção que não seja `DanfyError` vira `ERRO_RENDERIZACAO` nas etapas de layout e desenho, e `ERRO_INTERNO` nas demais. A causa original fica em `cause`, nunca em `detalhes`.

- [ ] **Passo 1:** Escrever os testes:
  - (privado) cada NFS-e real → PDF com 1 página, `metadados.chave` igual à chave e `xmlSha256` igual a `sha256(xml)` em hexadecimal;
  - (privado) a NFS-e de homologação 2376 com o seu evento real → `situacao 'cancelada'`, `situacaoOrigem 'evento'`, e o PDF contém `"CANCELADA"` e `"NFS-e SEM VALIDADE JURÍDICA"`;
  - XML real com valor adulterado → `ASSINATURA_INVALIDA`;
  - DPS → `TIPO_NAO_SUPORTADO`;
  - sintético assinado pela CA de teste e `deps.trustStore` da CA → sucesso;
  - evento de cancelamento + `situacao: 'normal'` → `situacao 'cancelada'`, `situacaoOrigem 'evento'`;
  - sem evento e `situacao: 'substituida'` → `'manual'`;
  - erro forçado no desenho (mock) → `ERRO_RENDERIZACAO` sem o XML na mensagem;
  - `index.ts` não exporta `renderSemAssinatura`.
- [ ] **Passo 2:** FAIL → **Passo 3:** implementar → **Passo 4:** PASS.
- [ ] **Passo 5:** Commit: `feat(core): render() de ponta a ponta`.

### Tarefa 15: Fixtures anonimizadas, regressão visual e CLI

**Arquivos:**
- Criar: `scripts/anonymize-fixture.ts`, `scripts/visual-report.ts`, `src/cli.ts`, `test/fixtures/anon/*.xml`, `test/golden/*.png`, `packages/core/README.md`
- Testar: `test/visual.test.ts`, `test/cli.test.ts`

**Interfaces:**
- `anonymize-fixture.ts <entrada.xml> <saida.xml>` troca:
  - CNPJ e CPF por documentos válidos fictícios;
  - `xNome`, `xLgr`, `email` e `fone` por valores fictícios;
  - `xDescServ`, `xInfComp` e `xPed` por texto genérico do mesmo tamanho;
  - `Id` e chave por uma chave fictícia de 50 dígitos.

  A estrutura e os valores monetários são mantidos. A assinatura deixa de ser válida, e por isso as fixtures anonimizadas usam `renderSemAssinatura`.
- `visual-report.ts` gera, para cada fixture privada, nosso PDF e o oficial em PNG a 150 dpi, com um diff `pixelmatch`, em `.superpowers/visual-report/index.html` (fora do git). É ferramenta de inspeção humana, não teste.
- CLI: `danfy render <xml> [--evento <xml>] [--situacao normal|cancelada|substituida] [--canhoto] [-o saida.pdf]`. Sai com 0 em sucesso. Em erro, sai com 1 e imprime `codigo: mensagem` (pt-BR).

- [ ] **Passo 1:** Gerar as fixtures anonimizadas a partir das 2 NFS-e reais. Conferir manualmente que nenhum nome, CNPJ, endereço ou descrição real restou (busca pelos valores originais nos arquivos gerados → zero ocorrências).
- [ ] **Passo 2:** Escrever os testes:
  - `visual.test.ts`: cada fixture anon renderizada (`renderSemAssinatura`) e convertida em PNG tem diferença de no máximo 0,1% dos pixels contra `test/golden/<nome>.png`. Na primeira execução, com `UPDATE_GOLDEN=1`, as imagens são gravadas e precisam de aprovação humana;
  - `cli.test.ts`: o CLI com uma fixture DPS sai com código 1 e stdout contendo `TIPO_NAO_SUPORTADO`; (privado) com uma NFS-e real gera um arquivo PDF de 1 página.
- [ ] **Passo 3:** FAIL → **Passo 4:** implementar o CLI e o script de relatório. Rodar `UPDATE_GOLDEN=1 pnpm --filter @danfy/core test visual` e `pnpm --filter @danfy/core visual-report`.
- [ ] **Passo 5: Revisão humana.** Abrir o relatório visual e comparar com os PDFs oficiais. Divergências de posição ou rótulo viram ajustes nas Tarefas 10 a 13 antes de aprovar os golden. Registrar no README do core as diferenças aceitas (por exemplo, a fonte Arimo).
- [ ] **Passo 6:** PASS em `pnpm test`, `pnpm typecheck` e `pnpm lint`.
- [ ] **Passo 7:** Commit: `feat(core): CLI, fixtures anonimizadas e regressão visual`.

---

## Depois deste plano

**Plano 2: `apps/web`** (Next.js, Supabase, API, histórico, administração, i18n), consumindo `render()` e `DanfyError`. Será escrito depois que o motor estiver aprovado no relatório visual. O limite de 10 s por geração (spec, seção 9) fica no Plano 2: `render()` roda num worker thread que é encerrado no tempo-limite, porque o core é síncrono em CPU.

**Fixtures disponíveis:** 2 NFS-e de produção, 2 NFS-e de homologação (uma delas cancelada pelo evento `e101101` incluído) e os 4 PDFs oficiais. **Pendente:** um evento de substituição real. O mantenedor fornecerá depois; até lá, só testes sintéticos.
