# @danfy/core

Motor que transforma o XML da NFS-e Nacional em DANFSe (PDF) conforme a NT-008 SE/CGNFS-e v1.02.

## Mapeamento NT-008 × PDFs oficiais

O teste `test/map-official.test.ts` compara o modelo (`mapDanfse`) com o texto dos PDFs oficiais das NFS-e reais
(`fixtures-private/`). Os PDFs oficiais vêm de dois geradores diferentes (produção e homologação), que divergem entre
si em formatação (`R$`, espaço antes de `%`, máscara de telefone e de código IBGE). Onde um campo diverge, vale a NT:

| Campo | NT-008 v1.02 (item 2.4.5) | PDF oficial | Adotado |
|---|---|---|---|
| `municipio` (cabeçalho) | `"Município: CCCC / CC"` | produção: `"Município: X - UF"`; homologação: `"X / UF"` | NT |
| `localPrestacao`, `localIncid` | `Município / UF / País`, país pelo código ISO de 2 letras (Ex.: `BR`) | produção: país `-` para localidade nacional; homologação: código do país | NT (`BR` para localidade nacional) |
| `codTrib` | `nn.nn.nn / nnn` | homologação omite `/ cTribMun` | NT |
| `ibgeCep` | `nnnnnnn / nn.nnn-nnn` | produção: `nn.nnnnn / nn.nnn-nnn` | NT |
| `endereco` | `ccc, ccc, ccc, ccc` | homologação: `xLgr, nro - xBairro` | NT |
| `prestador.fone`, `prestador.email` | caminho `DPS/prest/fone` e `DPS/prest/email` (as notas reais só têm CNPJ em `prest`) | produção: `-`; homologação: `emit/fone` e `emit/email` | `emit` (mesmo critério de nome e endereço) |
| `totaisAproximados` | `Federais: R$ ou % ; Estaduais: ... ; Municipais: ...` (Nota 10) | produção: `Federais: R$ x; Estaduais: ...;` | NT |
| `ambGer`, `tpAmb`, `tpRetPisCofins` | descrição da opção | produção imprime o código (ou `código - descrição`) | NT |

Leiautes: as notas de produção seguem os esquemas 2026-02-09 e as de homologação os de 2026-10-20 (produção restrita).
Onde o leiaute novo mudou o caminho (`finNFSe`, `CST`/`cClassTrib` sem `gIBSCBS`, `imovel/gUnidImob/inscImobFisc`,
`vCalcAjusteBCIBSCBS` + `vCalcAjusteBCLocImoveis`, `vAjusteBC/vAjusteBCISSQN` ou `vCalcAjusteBCISSQN` para Total
Deduções/Reduções), o mapeamento lê o caminho da NT e, na falta dele, o do leiaute novo (caminhos exatos em
`src/documents/danfse/map-taxes.ts`).

## Uso da biblioteca

```ts
import { render, mensagem, DanfyError } from "@danfy/core";

try {
  const r = await render({
    xml, // string ou Uint8Array (UTF-8) da NFS-e autorizada (com assinatura do Sistema Nacional)
    eventoXml, // opcional: evento de cancelamento (e101101, e105104, e305101) ou por substituição (e105102)
    options: { situacao: "normal", canhoto: false, maxBytes: 1_048_576 },
  });
  r.pdf; // Uint8Array com o DANFSe (1 página A4)
  r.metadados; r.situacao; r.situacaoOrigem; r.xmlSha256; r.layoutVersao; r.motorVersao; r.avisos;
} catch (e) {
  if (e instanceof DanfyError) console.error(`${e.codigo}: ${mensagem(e.codigo, "pt-BR", e.detalhes)}`);
}
```

`mensagem(codigo, locale, detalhes)` usa `detalhes.motivo` quando refina a mensagem: `TIPO_NAO_SUPORTADO` com
`motivo: "DPS"` pede o XML da NFS-e autorizada, com `"NFE55"` diz que a NF-e modelo 55 (DANFE) ainda não é suportada,
e nos demais casos diz que o arquivo não é uma NFS-e de Padrão Nacional.

### `DanfyError` é seguro para log

`DanfyError` pode ser registrado inteiro (`JSON.stringify`, `util.inspect`, `console.error(e)`): `message` vem de
`mensagem` (texto fixo), `detalhes` só contém nomes de campo, caminhos, contagens e códigos, e `cause` é outro
`DanfyError` ou `{ name }` — o nome da classe do erro original. Erros de bibliotecas (xmldom, xmllint-wasm,
xml-crypto, pdf-lib...) nunca são guardados, porque suas mensagens podem conter trechos do XML
(`test/error-privacy.test.ts`). No `EVENTO_INVALIDO` com `motivo: "MALFORMADO"`, `detalhes.causa` informa o código
interno da carga (`ARQUIVO_GRANDE`, `ENCODING`, `DTD`, `PARSE`).

Eventos aceitos (`tiposEventos_v1.01.xsd`): `e101101` (cancelamento), `e105104` (cancelamento deferido por análise
fiscal) e `e305101` (cancelamento por ofício) → `cancelada`; `e105102` (cancelamento por substituição) →
`substituida`. Os demais (ex.: `e101103` solicitação de análise fiscal, `e105105` cancelamento indeferido) →
`EVENTO_INVALIDO` com `motivo: "TIPO"`.

`options.situacao` fora de `"normal" | "cancelada" | "substituida"` é erro de programação do chamador: `render`
rejeita com `TypeError("situacao inválida")` antes de qualquer processamento (não é `DanfyError`). `options.locale`
está reservado para mensagens e hoje não tem efeito em `render` (o PDF é sempre pt-BR); para texto ao usuário use
`mensagem(e.codigo, locale, e.detalhes)`.

A ordem das etapas é carga → tipo → XSD → assinatura → evento → mapeamento → layout → desenho. Com `eventoXml`, a
situação vem do evento (e a `situacao` manual divergente é ignorada com o aviso `SITUACAO_MANUAL_IGNORADA`).

### Subcaminho de teste `@danfy/core/testing`

`renderSemAssinatura(input, deps?)` é igual a `render`, mas **não** verifica a assinatura da NFS-e (a do evento
continua verificada). Existe só para as fixtures anonimizadas, cuja assinatura deixou de valer; nunca use em produção.
O módulo lança **ao ser importado** se não estiver num ambiente de teste (`NODE_ENV=test` ou `VITEST` definido; o
vitest define os dois): um import acidental em código de produção falha na carga, em vez de desligar a assinatura.

## Assinatura: risco residual

A NFS-e (e o evento) só é aceita com assinatura XMLDSig válida do Sistema Nacional NFS-e (CNPJ do SERPRO no SAN do
certificado), com cadeia até uma raiz ICP-Brasil embutida. Duas escolhas deixam um risco residual, aceito na v1:

- **Sem verificação de revogação** (sem LCR/OCSP: o motor não acessa a rede). Um certificado revogado, mas dentro da
  validade, é aceito.
- **Validade conferida no `dhProc`** (data de processamento declarada no próprio XML assinado), não na data atual —
  necessário para que notas antigas continuem renderizáveis depois que o certificado expira.

Juntas, elas significam que, **se a chave privada do certificado do SERPRO vazar**, o atacante pode assinar notas
falsas com `dhProc` retroativo (dentro da validade do certificado vazado) e o motor as aceitará, mesmo depois de o
certificado ser revogado. Mitigação fora do motor: consultar a NFS-e no portal nacional (o QR Code aponta para ele)
quando a autenticidade importar, e atualizar o trust store/política se o Sistema Nacional trocar de certificado após
um incidente. Ver também `src/reference/icp-brasil/README.md`.

## Recursos embutidos e bundlers

Nenhum recurso é baixado em tempo de execução. Os XSD (`src/reference/xsd/`) e os certificados ICP-Brasil
(`src/reference/icp-brasil/`) **não** são lidos do disco em tempo de execução: `scripts/gen-embedded.ts` os converte em
módulos TypeScript versionados (`src/reference/generated/xsd-sets.ts` e `src/reference/generated/icp-brasil.ts`,
cabeçalho "gerado — não editar"), importados por `src/validation/xsd.ts` e `src/validation/trust-store.ts`. Depois de
alterar um XSD ou PEM:

```
pnpm --filter @danfy/core gen-embedded
```

`test/embedded.test.ts` regenera em memória e falha se os arquivos versionados divergirem das fontes. Fontes Arimo e
logomarca continuam lidas com `new URL("./arquivo", import.meta.url)` literal (padrão que os bundlers copiam).

**Plano 2 (Next.js):** adicionar `xmllint-wasm` a `serverExternalPackages` no `next.config` — o pacote carrega o seu
`.wasm` do próprio diretório e não pode ser empacotado pelo webpack.

## CLI

```
danfy render <xml> [--evento <xml>] [--situacao normal|cancelada|substituida] [--canhoto] [-o saida.pdf]
```

- Sem `-o`, grava `<nome-da-entrada>.pdf` ao lado do XML.
- Sucesso: imprime o caminho do PDF e sai com 0. Erro: imprime `codigo: mensagem` (pt-BR) e sai com 1. Argumentos
  inválidos: mostra o uso e sai com 1. O conteúdo do XML nunca é impresso.
- Falha ao gravar o PDF: `ERRO_INTERNO: ... Não foi possível gravar o arquivo de saída: <caminho>`, sai com 1.
- Launcher: o `bin` `danfy` é `bin/danfy.mjs`, que registra o `tsx` resolvido a partir do próprio pacote (não do
  diretório atual) e chama `main()` de `src/cli.ts` — funciona de qualquer pasta, com caminhos relativos ao diretório
  atual: `node <repo>/packages/core/bin/danfy.mjs render nota.xml` (ou `danfy render nota.xml` quando o pacote estiver
  linkado/instalado). O `tsx` é necessário enquanto o pacote não tem build.
- Também: `pnpm --filter @danfy/core danfy render /caminho/absoluto/nota.xml` (o pnpm roda o script na pasta do
  pacote; use caminhos absolutos) ou `tsx src/cli.ts render ...` (o módulo só executa `main` quando é a entrada).

## Fixtures anonimizadas, golden e relatório visual

`test/fixtures/anon/` é gerado a partir de `fixtures-private/` (fora do git) por `scripts/anonymize-fixture.ts`:

```
pnpm --filter @danfy/core anonymize-fixtures          # = tsx scripts/anonymize-fixture.ts --todas
tsx scripts/anonymize-fixture.ts <entrada.xml> <saida.xml> [<entrada2.xml> <saida2.xml> ...]
```

- Troca CNPJ/CPF/NIF/CNPJAutor por documentos fictícios com DV válido (mapeamento consistente na execução: a nota e o
  seu evento, processados juntos, recebem a mesma chave fictícia); `xNome`, `xFant`, endereço (`xLgr`, `nro`, `xCpl`,
  `xBairro`, `CEP`, `xCidade`, `cEndPost`), `fone`, `email`, `IM`; texto livre (`xDescServ`, `xInfComp`, `xPed`,
  `xItemPed`, `xOutInf`, `docRef`, `idDocTec`, `cObra`, `inscImobFisc`, `xMotivo`) por texto genérico do mesmo
  tamanho; `nDFSe`, `verAplic`; a chave de 50 dígitos (mantidos município, ambiente, tipo de inscrição, nNFSe e AAMM;
  CNPJ, código numérico e DV fictícios) e todo `Id`/`URI` que a contém; dentro de `<Signature>`, `X509Certificate`,
  `SignatureValue` e `DigestValue` por base64 fictício. Estrutura, valores, códigos e datas são mantidos (o XSD
  continua válido; a assinatura não).
- Verificação de vazamento automática: todo valor original não estrutural com 4+ caracteres é procurado na saída; se
  algum aparecer, o script sai com 1 e lista só os nomes dos elementos. `test/anonymize.test.ts` repete a verificação
  contra `fixtures-private/` (quando presente).
- Os nomes são fixos: `anon-prod-1`, `anon-prod-2`, `anon-homolog-1`, `anon-homolog-2-cancelada` e
  `anon-evento-cancelamento`.

Regressão visual (`test/visual.test.ts`): cada fixture anonimizada é renderizada com `renderSemAssinatura`
(`anon-homolog-2-cancelada` com o evento, reassinado no teste por uma CA de teste) e rasterizada a 150 dpi; a diferença
para `test/golden/<nome>.png` deve ser ≤ 0,1% dos pixels (pixelmatch). Para regravar após uma mudança intencional de
layout — e revisar as imagens antes do commit:

```
UPDATE_GOLDEN=1 pnpm --filter @danfy/core test visual
```

Relatório visual (inspeção humana, não é teste): `pnpm visual-report` (na raiz) renderiza cada NFS-e de
`fixtures-private/` com `render` (assinatura real, evento quando houver, com canhoto) e o PDF oficial, ambos a 150 dpi,
e grava lado a lado, com o diff e o percentual de pixels diferentes, em `.superpowers/visual-report/index.html`
(fora do git: contém dados reais).

## Testes com dados reais e cadeia do SERPRO

- `fixtures-private/` (fora do git) tem NFS-e reais; os testes que dependem dela usam `describe.skipIf`. Numa máquina
  que deve tê-las (ex.: a do mantenedor antes de uma release), rode com `REQUIRE_PRIVATE_FIXTURES=1 pnpm test`: a
  ausência da pasta passa a ser falha em vez de pular. Títulos e saídas de teste identificam as notas só por índice
  (`nota #1`), nunca pelo nome do arquivo (que contém CNPJ/chave).
- Nenhum certificado final (leaf) é versionado: o do Sistema Nacional NFS-e traz dados pessoais de quem o solicitou.
  `test/serpro-chain.test.ts` roda sempre (também em CI) e prova, só com certificados de AC (públicos) do trust store
  embutido, que a cadeia emissora do Sistema Nacional está presente: `AC SERPRO Final SSL` → `AC SERPRO v4` →
  `Raiz Brasileira v5` (`checkIssued` + `verify` numa data fixa da validade). A prova com o certificado final real
  (cadeia + `SIGNATARIO_SISTEMA_NACIONAL_NFSE`) roda só com `fixtures-private/`: o certificado é extraído em memória do
  `KeyInfo` da assinatura externa e nunca gravado em disco.

## Serviço Prestado e altura liberada

- `descCodTrib` e `xDescServ` não são truncados no mapeamento: a NT-008 (item 2.1) diz que as quantidades de
  caracteres sugeridas não são obrigatórias e que "..." é para quando o campo não comporta o texto (o XSD já limita
  a 600 e 2000 caracteres). O "..." só aparece no desenho, quando o texto não cabe na altura disponível.
- Na área de descrição do bloco SERVIÇO PRESTADO, `descCodTrib` (sem rótulo, 7pt) quebra em quantas linhas precisar,
  no máximo 3 (sem tirar da descrição o rótulo e ao menos uma linha); "Descrição do Serviço" começa logo abaixo da
  última linha desenhada e ocupa toda a altura restante do bloco (`src/layout/servico.ts`).
- A altura liberada (blocos/linhas suprimidos e canhoto desligado) é distribuída pela **necessidade medida**
  (`computeLayout(model, { canhoto, medir })`, `src/layout/flow.ts`):
  - `needDesc` = altura extra para a área do serviço exibir `descCodTrib` (≤ 3 linhas), o rótulo e `xDescServ`
    inteira; `needInfo` = altura extra para INFORMAÇÕES COMPLEMENTARES exibir o texto inteiro mais a linha reservada
    de Totais Aproximados (ambas além da altura-base do layout, arredondadas para cima em 4 casas);
  - se `needDesc + needInfo ≤ liberada`: cada área recebe a sua necessidade e a **sobra vai para a descrição do
    serviço** (é ela que absorve o espaço em branco);
  - senão, a altura liberada é dividida na proporção das necessidades (4 casas, soma exata).
  - Sem `medir`, metade para cada área (comportamento original). `render()` sempre passa o medidor
    (`src/pdf/measure.ts`): o mesmo `fitText`, a mesma fonte (Arimo Regular) e a mesma entrelinha do desenhador,
    para que medição e desenho concordem.

## Margens (spec §8.3)

A NT-008 é ambígua: o item 2.2.2 fixa a margem em 0,15–0,20 cm, e o item 2.4.5 posiciona os blocos a 0,30 cm da borda
(largura útil de 20,40 cm). **Interpretação adotada:** as coordenadas do item 2.4.5 são a referência e são medidas a
partir da borda do papel; a borda externa de 1pt é desenhada no limite da área útil (x de 0,30 a 20,70 cm, a partir de
y = 0,30 cm) e termina na base do último bloco desenhado — não vai até o pé da página. Registrado também em
`src/layout/danfse-nt008-v1.02.ts`.

## Diferenças aceitas em relação aos PDFs oficiais

- Fonte: Arimo (SIL OFL, métrica compatível com Arial/Helvetica) em vez da fonte dos geradores oficiais; o desenho
  dos glifos e as larguras diferem levemente.
- Formatação conforme a NT-008 onde os geradores oficiais divergem (tabela acima): `%` sem espaço, país `BR` para
  localidade nacional, descrição em vez de código em `ambGer`/`tpAmb`, máscaras de IBGE/CEP e telefone.
- A revisão humana do relatório visual ainda está pendente; diferenças de leiaute observadas (ex.: rótulos `NFS-E` em
  caixa alta onde os oficiais usam `NFS-e`, linhas vazias do ISSQN suprimidas pelo oficial, altura reservada à
  descrição do serviço) estão listadas no relatório da Tarefa 15 e ainda não foram aceitas nem corrigidas.
- O gerador oficial de homologação usa um leiaute próprio (rótulos e posições diferentes, marca d'água "CANCELADA"
  maior e em outra posição); a comparação com ele é só indicativa.
