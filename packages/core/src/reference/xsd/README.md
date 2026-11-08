# Esquemas XSD oficiais da NFS-e Nacional (leiaute 1.01)

Origem: portal https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica, baixados em 2026-11-07.
Cada pasta e um conjunto de esquemas (NFSe, DPS, evento, pedRegEvento, tiposComplexos, tiposEventos, tiposSimples, xmldsig-core-schema). Os `schemaLocation` ja apontam para arquivos locais (nenhuma edicao de caminho foi necessaria).

| Pasta | Zip (URL sob .../biblioteca/documentacao-tecnica/) | SHA-256 do zip |
|---|---|---|
| `nfse-1.01-pr-20261020/` (conjunto B, producao restrita) | `producao-restrita/esquemas_prod_restrita_20261020.zip` | `25fdcecc651a67a216496ab10d7566631e6ed10f721e37d62c7845dadb0ea267` |
| `nfse-1.01-20260209/` (conjunto A, documentacao atual; pasta `Schemas/1.01`) | `documentacao-atual/nfse-esquemas_xsd-v1-01-20260209.zip` | `e7935cbd9470527c6cc32984c1b2263e614183bf0139ce2733eaaed2de9a8072` |

Os XMLs de producao reais (SefinNacional 1.6.0) seguem o conjunto A; os de homologacao seguem o B. `validateXsd` aceita o documento se valido em qualquer conjunto (B primeiro).

## Edicoes no conteudo oficial (unicas)
Em XSD nao ha ancoras de regex (`^`/`$` seriam literais; padroes sao implicitamente ancorados) e o libxml2 rejeita o valor. Conjunto A apenas:

| Arquivo | Tipo | Antes | Depois |
|---|---|---|---|
| `nfse-1.01-20260209/tiposSimples_v1.01.xsd` | `TSSerieDPS` | `^0{0,4}\d{1,5}$` | `0{0,4}\d{1,5}` |

Nenhum outro padrao com esse defeito existe nos dois conjuntos. O conjunto B nao foi editado.

## Dominios confirmados
`indDest` (`TSRTCIndDest`, tiposSimples): valores `0` e `1`.
- 0: o destinatario e o proprio tomador/adquirente identificado na NFS-e (tomador = adquirente = destinatario);
- 1: o destinatario nao e o proprio adquirente, podendo ser outra pessoa, fisica ou juridica (ou equiparada), ou um estabelecimento diferente do indicado como tomador.

Codigos de evento (`TSCodigoEventoNFSe`, `tiposEventos`):
- `e101101` Cancelamento de NFS-e (confirmado pela fixture real)
- `e105102` Cancelamento de NFS-e por Substituicao
- `e105104` Cancelamento de NFS-e Deferido por Analise Fiscal
- `e105105` Cancelamento de NFS-e Indeferido por Analise Fiscal
- `e305101` Cancelamento de NFS-e por Oficio

Mapeamento em `src/documents/danfse/event.ts`: `e101101`, `e105104` e `e305101` cancelam a nota (`cancelada`);
`e105102` e `substituida`; `e105105` (indeferido) e os demais codigos nao alteram a situacao e sao recusados
(`EVENTO_INVALIDO`, motivo `TIPO`).
