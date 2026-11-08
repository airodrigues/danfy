# Trust store ICP-Brasil

Certificados embutidos usados por `loadIcpBrasilTrustStore()` (`src/validation/trust-store.ts`)
para validar a cadeia da assinatura do Sistema Nacional NFS-e. Nenhum acesso à rede em tempo de
execução.

- `roots/` — âncoras de confiança: Autoridade Certificadora Raiz Brasileira v5 a v12.
- `intermediates/` — ACs intermediárias (176), todas verificadas como emitidas, direta ou
  indiretamente, por uma das raízes acima (assinatura + `checkIssued`). Certificados repetidos
  (mesmo SHA-256) foram eliminados.

## Procedência

Obtidos em 2026-11-07 do repositório de certificados da AC Raiz do ITI
(<https://www.gov.br/iti> → Repositório). Os mesmos bytes foram servidos por HTTP e HTTPS.

| Arquivo | URL | SHA-256 do download |
| --- | --- | --- |
| ACcompactado.zip | https://acraiz.icpbrasil.gov.br/credenciadas/CertificadosAC-ICP-Brasil/ACcompactado.zip | `8617ea8c102c7c8e21f08e28b4ff836a4dbcdaa46fcb097c814c779c1833d910` |
| ICP-Brasilv5.crt | https://acraiz.icpbrasil.gov.br/credenciadas/RAIZ/ICP-Brasilv5.crt | `5bd85f219695dabe6cf3d4bd713d9bd8e41b2323194022acf1acd658daef148a` |
| ICP-Brasilv6.crt | https://acraiz.icpbrasil.gov.br/credenciadas/RAIZ/ICP-Brasilv6.crt | `a91e45782e58755dffc6621cb05c2342db74398ffc6e930b0b3a23325a3bfdfd` |
| ICP-Brasilv7.crt | https://acraiz.icpbrasil.gov.br/credenciadas/RAIZ/ICP-Brasilv7.crt | `4fe1d8599fc00f0b61b12391c98d97af36bcada115bd894f8755e01e212bc4be` |
| ICP-Brasilv8.crt | https://acraiz.icpbrasil.gov.br/credenciadas/RAIZ/ICP-Brasilv8.crt | `011b0326af1a404723b1afac154b72fd69148523dbd1a4c4fa3325db4600e8b0` |
| ICP-Brasilv9.crt | https://acraiz.icpbrasil.gov.br/credenciadas/RAIZ/ICP-Brasilv9.crt | `ed1c7e2bf4455c8d4ac6dc5ea657be63e6da68480986956826a44be01d1bf99a` |
| ICP-Brasilv10.crt | https://acraiz.icpbrasil.gov.br/credenciadas/RAIZ/ICP-Brasilv10.crt | `3b3ef39649ba13e10a99bc042cfc112723d8e0503326174f15ab89941a0f33e0` |
| ICP-Brasilv11.crt | https://acraiz.icpbrasil.gov.br/credenciadas/RAIZ/ICP-Brasilv11.crt | `1437394beb7eb04180a94c480319f432dc27ca9d6ebc036b73f10e2a17a7d7d8` |
| ICP-Brasilv12.crt | https://acraiz.icpbrasil.gov.br/credenciadas/RAIZ/ICP-Brasilv12.crt | `ce6c66c73e41b12881ea8a9b8cb7efef9a482ea012c3cd3b843667e37a7a145c` |

SHA-256 (impressão digital) das raízes:

| Raiz | Validade | SHA-256 do certificado |
| --- | --- | --- |
| v5 | 2016-03-02 a 2029-03-02 | `CA:A5:3F:C6:09:1C:69:51:88:7C:97:6E:37:8F:6E:F8:9A:A6:37:7C:55:D9:7B:64:75:42:2B:71:ED:7E:9B:17` |
| v6 | 2018-12-28 a 2038-12-28 | `3B:DB:9B:50:93:52:F1:D3:D7:1C:2B:F6:4D:9A:38:A4:E6:CE:BD:A2:78:09:D7:7F:7A:C4:76:CB:DE:6E:31:4A` |
| v7 | 2018-12-28 a 2038-12-28 | `56:57:E7:05:80:EB:67:89:83:F3:ED:7D:FC:E0:91:D8:4C:AE:65:49:38:9A:47:FC:CD:A8:D0:E4:DC:2C:F5:76` |
| v8 | 2018-09-25 a 2031-09-25 | `CD:54:06:F6:1A:8D:5D:08:A3:79:7D:A0:44:BE:66:9C:55:5C:2D:8B:82:1D:67:57:7F:0A:2C:E3:A1:A2:77:E1` |
| v9 | 2018-09-25 a 2031-09-25 | `CD:D1:14:9D:CF:C1:37:C4:C3:4F:A8:44:CF:59:2C:FB:FE:A0:5C:B1:3B:77:0A:D5:E1:F0:C7:FC:8C:9C:43:BF` |
| v10 | 2019-07-01 a 2032-07-01 | `6E:0B:FF:06:9A:26:99:4C:15:DE:2C:48:88:CC:54:AF:84:88:2E:54:95:B7:FB:F6:6B:E9:CC:FF:EC:74:89:F6` |
| v11 | 2019-07-01 a 2032-07-01 | `14:06:71:00:58:18:0F:A4:08:1A:AB:3F:24:6F:17:02:42:9C:55:2A:11:FA:31:43:B8:4C:88:CB:3A:B8:E5:E7` |
| v12 | 2024-10-22 a 2037-10-22 | `D8:47:8E:37:CE:19:C6:90:CF:65:73:81:E6:8F:E6:00:E4:E1:A0:42:53:68:30:F0:68:47:E0:3E:55:4C:4B:01` |

As raízes v11 e v12 vão além do mínimo pedido no plano (v5 a v10): são raízes oficiais e
vigentes da ICP-Brasil, e 26 ACs do pacote compactado (entre elas AC SERPRO v5 e AC Secretaria
da Receita Federal do Brasil v5) só encadeiam até a v12.

## Limitações

- **Revogação não é verificada** (sem LCR/OCSP — o motor não acessa a rede). Um certificado
  revogado, mas dentro da validade, é aceito.
- A validade (`notBefore`/`notAfter`) de cada certificado do caminho é conferida na data
  `opts.at` (para a NFS-e, o `dhProc`), não na data atual.
- **Risco residual (revogação ausente + validade no `dhProc`):** se a chave privada do
  certificado do Sistema Nacional (SERPRO) vazar, notas falsas assinadas com ela e com `dhProc`
  retroativo (dentro da validade do certificado) são aceitas, mesmo depois da revogação. Aceito
  na v1; a mitigação é a consulta ao portal nacional (QR Code) quando a autenticidade importar.
  Ver "Assinatura: risco residual" no README do pacote.

## Atualização

Baixar novamente os arquivos acima, extrair o zip, converter para PEM (um certificado por
arquivo), descartar autoassinados que não sejam raízes oficiais e duplicatas, conferir que toda
intermediária encadeia até uma raiz de `roots/`, e atualizar as tabelas deste arquivo.
