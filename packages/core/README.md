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
