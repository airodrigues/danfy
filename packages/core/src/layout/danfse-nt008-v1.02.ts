import { LIMITES, type DanfsePessoa, type DanfseModel } from "../documents/danfse/model.js";
import type { BlockSpec, FieldSpec, LayoutSpec } from "./spec.js";

// Transcrição do item 2.4.5 (Tamanho dos Campos) da NT-008 v1.02, com os rótulos do Anexo I.
// Onde a tabela 2.4.5 e o Anexo I divergem na disposição, vale o Anexo I (item 2.2.4 o torna obrigatório):
//  - "Regime de Apuração Tributária pelo SN" fica em x 5,41 (largura 10,19), não em 10,51;
//  - ISSQN, 1ª linha: título do bloco na coluna 1; "Tipo de Tributação do ISSQN" em 5,41 (w 5,09) e
//    "Município / Sigla UF / País de Incidência do ISSQN" em 10,51 (w 10,19).
// Rótulos dos três totais em destaque (vServ, vLiq, vTotNF) em CAIXA ALTA como no Anexo I, com emphasis.
// labelStyle "ident" vale apenas para o bloco identificacao; os demais usam "campo".
// maxChars: LIMITES quando existe; senão a coluna "Tam." da transcrição.
//
// Margens (spec §8.3, interpretação documentada): o item 2.2.2 fixa a margem em 0,15–0,20 cm, mas o item 2.4.5
// posiciona os blocos a 0,30 cm da borda (largura útil 20,40 cm). Adotado: as coordenadas do 2.4.5 são a referência,
// medidas a partir da BORDA DO PAPEL (x = 0,30 é 0,30 cm da borda esquerda da folha A4). A borda externa de 1pt é
// desenhada no limite da área útil (x 0,30–20,70 cm, a partir de y 0,30 cm) e termina na base do último bloco
// desenhado (não se estende até o pé da página). Ver pdf/draw.ts e o README do core.

const C1 = 0.3;
const C2 = 5.41;
const C3 = 10.51;
const C4 = 15.62;
const W = 5.09; // 1 coluna
const W2 = 10.19; // 2 colunas
const WF = 20.4; // largura total
const H = 0.63;

type Extra = Partial<Pick<FieldSpec, "shaded" | "wrap" | "growable" | "labelStyle" | "emphasis">>;
type Getter = (m: DanfseModel) => string;

function f(
  id: string,
  label: string | null,
  x: number,
  y: number,
  w: number,
  h: number,
  value: Getter,
  maxChars?: number,
  extra: Extra = {},
): FieldSpec {
  const spec: FieldSpec = { id, value, label, x, y, w, h, labelStyle: "campo", ...extra };
  if (maxChars !== undefined) spec.maxChars = maxChars;
  return spec;
}

/** Campo cujo id é uma chave string do modelo (acessor direto). */
type StringKey = { [K in keyof DanfseModel]: DanfseModel[K] extends string ? K : never }[keyof DanfseModel];
const field = (
  id: StringKey,
  label: string | null,
  x: number,
  y: number,
  w: number,
  h: number,
  max?: number,
  extra?: Extra,
) => f(id, label, x, y, w, h, (m) => m[id], max, extra);

/** Caixa especial (logo, título, QR): o desenhador a trata pelo id. */
const box = (id: string, x: number, y: number, w: number, h: number): FieldSpec =>
  f(id, null, x, y, w, h, () => "");

/** Monta as linhas visuais (índices contíguos em `fields`) a partir de grupos de campos. */
function build(
  id: BlockSpec["id"],
  title: string | null,
  y: number,
  h: number,
  groups: FieldSpec[][],
  extra: Partial<BlockSpec> = {},
): BlockSpec {
  const fields = groups.flat();
  let n = 0;
  const rows = groups.map((g) => g.map(() => n++));
  return { id, title, y, h, fields, rows, ...extra };
}

/**
 * Bloco de pessoa (prestador, tomador, destinatário, intermediário): título na coluna 1 da 1ª linha;
 * `ys` = y das três linhas (documento, nome, endereço). Destinatário não tem Indicador Municipal.
 */
function pessoaBlock(
  id: BlockSpec["id"],
  title: string,
  ys: [number, number, number],
  h: number,
  get: (m: DanfseModel) => DanfsePessoa | null,
  opts: { im: boolean; suppressible?: BlockSpec["suppressible"]; extraRows?: FieldSpec[][] },
): BlockSpec {
  const v =
    (k: keyof DanfsePessoa): Getter =>
    (m) =>
      get(m)?.[k] ?? "";
  const [y1, y2, y3] = ys;
  const row1 = [f(`${id}.doc`, "CNPJ / CPF / NIF", C2, y1, W, H, v("doc"), LIMITES.doc)];
  if (opts.im) {
    row1.push(f(`${id}.IM`, "Indicador Municipal (Inscrição)", C3, y1, W, H, v("IM"), LIMITES.IM));
  }
  row1.push(f(`${id}.fone`, "Telefone", C4, y1, W, H, v("fone"), LIMITES.fone));
  const row2 = [
    f(`${id}.xNome`, "Nome / Nome Empresarial", C1, y2, W2, H, v("xNome"), LIMITES.xNome),
    f(`${id}.municipioUf`, "Município / Sigla UF", C3, y2, W, H, v("municipioUf"), LIMITES.municipioUf),
    f(`${id}.ibgeCep`, "Código IBGE / CEP", C4, y2, W, H, v("ibgeCep"), LIMITES.ibgeCep),
  ];
  const row3 = [
    f(`${id}.endereco`, "Endereço", C1, y3, W2, H, v("endereco"), LIMITES.endereco),
    f(`${id}.email`, "E-mail", C3, y3, W2, H, v("email"), LIMITES.email),
  ];
  const extra: Partial<BlockSpec> = { rowSuppressible: { 2: "nota1-row" } };
  if (opts.suppressible) extra.suppressible = opts.suppressible;
  return build(id, title, y1, h, [row1, row2, row3, ...(opts.extraRows ?? [])], extra);
}

const cabecalho = build("cabecalho", null, 0.3, 1.16, [
  [
    box("logo", 0.49, 0.44, 4.0, 0.85),
    box("titulo", C2, 0.3, W2, 1.16),
    field("municipio", null, C4, 0.3, W, 0.64, LIMITES.municipio),
  ],
  [field("ambGer", null, C4, 0.97, W, 0.24)],
  [field("tpAmb", null, C4, 1.22, W, 0.24)],
]);

const ident: Extra = { labelStyle: "ident" };

const identificacao = build("identificacao", null, 1.48, 2.84, [
  [
    field("chaveAcesso", "CHAVE DE ACESSO DA NFS-E", C1, 1.48, 15.3, 0.77, LIMITES.chaveAcesso, ident),
    box("qr", 17.48, 1.67, 1.52, 1.52),
  ],
  [
    field("nNFSe", "NÚMERO DA NFS-E", C1, 2.27, W, 0.67, LIMITES.nNFSe, ident),
    field("dCompet", "COMPETÊNCIA DA NFS-E", C2, 2.27, W, 0.67, 10, ident),
    field("dhProc", "DATA E HORA DA EMISSÃO DA NFS-E", C3, 2.27, W, 0.67, 19, ident),
  ],
  [
    field("nDPS", "NÚMERO DA DPS", C1, 2.96, W, 0.67, LIMITES.nDPS, ident),
    field("serie", "SÉRIE DA DPS", C2, 2.96, W, 0.67, LIMITES.serie, ident),
    field("dhEmi", "DATA E HORA DA EMISSÃO DA DPS", C3, 2.96, W, 0.67, 19, ident),
  ],
  [
    field("tpEmit", "EMITENTE DA NFS-E", C1, 3.65, W, 0.67, LIMITES.tpEmit, { ...ident, shaded: true }),
    field("cStat", "SITUAÇÃO DA NFS-E", C2, 3.65, W, 0.67, LIMITES.cStat, ident),
    field("finNFSe", "FINALIDADE", C3, 3.65, W, 0.67, LIMITES.finNFSe, ident),
    box("qrTexto", 15.8, 3.36, 4.72, 0.68),
  ],
]);

const prestador = pessoaBlock("prestador", "PRESTADOR / FORNECEDOR", [4.34, 4.98, 5.62], 2.58, (m) => m.prestador, {
  im: true,
  extraRows: [
    [
      f("prestador.opSimpNac", "Simples Nacional na Data de Competência", C1, 6.28, W, H, (m) => m.prestador.opSimpNac, LIMITES.opSimpNac),
      f("prestador.regApTribSN", "Regime de Apuração Tributária pelo SN", C2, 6.28, W2, H, (m) => m.prestador.regApTribSN, LIMITES.regApTribSN),
    ],
  ],
});
const tomador = pessoaBlock("tomador", "TOMADOR / ADQUIRENTE", [6.92, 7.56, 8.22], 1.94, (m) => m.tomador, { im: true, suppressible: "nota2" });
const destinatario = pessoaBlock("destinatario", "DESTINATÁRIO DA OPERAÇÃO", [8.86, 9.5, 10.16], 1.94, (m) => m.destinatario, { im: false, suppressible: "nota3" });
const intermediario = pessoaBlock("intermediario", "INTERMEDIÁRIO DA OPERAÇÃO", [10.8, 11.44, 12.09], 1.94, (m) => m.intermediario, { im: true, suppressible: "nota2" });

const servico = build("servico", "SERVIÇO PRESTADO", 12.74, 1.69, [
  [
    field("codTrib", "Código de Tributação Nacional / Municipal", C2, 12.74, W, H, LIMITES.codTrib),
    // cNBS formatado n.nnnn.nn.nn = 12 caracteres (LIMITES; a transcrição diz 9).
    field("cNBS", "Código da NBS", C3, 12.74, W, H, LIMITES.cNBS),
    field("localPrestacao", "Local da Prestação / Sigla UF / País", C4, 12.74, W, H, LIMITES.localPrestacao),
  ],
  // descCodTrib e xDescServ formam uma área única (layout/servico.ts): descCodTrib em até 3 linhas e a descrição
  // logo abaixo, até a base de xDescServ. Sem maxChars: o "..." só entra se o texto não couber na altura.
  [field("descCodTrib", null, C1, 13.39, WF, 0.38, undefined, { wrap: true })],
  [field("xDescServ", "Descrição do Serviço", C1, 13.79, WF, H, undefined, { growable: true, wrap: true })],
]);

const issqn = build(
  "issqn",
  "TRIBUTAÇÃO MUNICIPAL (ISSQN)",
  14.43,
  2.59,
  [
    [
      field("tribISSQN", "Tipo de Tributação do ISSQN", C2, 14.43, W, H, LIMITES.tribISSQN),
      field("localIncid", "Município / Sigla UF / País de Incidência do ISSQN", C3, 14.43, W2, H, LIMITES.localIncid),
    ],
    [
      field("regEspTrib", "Regime Especial de Tributação do ISSQN", C1, 15.08, W, H, LIMITES.regEspTrib),
      field("tpImunidade", "Tipo de Imunidade do ISSQN", C2, 15.08, W, H, LIMITES.tpImunidade),
      field("tpSusp", "Suspensão da Exigibilidade do ISSQN", C3, 15.08, W, H, LIMITES.tpSusp),
      field("nProcesso", "Número Processo Suspensão", C4, 15.08, W, H, LIMITES.nProcesso),
    ],
    [
      field("tpBM", "Benefício Municipal", C1, 15.73, W, H, LIMITES.tpBM),
      field("calcBM", "Cálculo do BM", C2, 15.73, W, H),
      field("totDedRed", "Total Deduções/Reduções", C3, 15.73, W, H),
      field("vDescIncondISSQN", "Desconto Incondicionado", C4, 15.73, W, H),
    ],
    [
      field("vBC", "BC ISSQN", C1, 16.37, W, H),
      field("pAliqAplic", "Alíquota Aplicada", C2, 16.37, W, H),
      field("tpRetISSQN", "Retenção do ISSQN", C3, 16.37, W, H, LIMITES.tpRetISSQN),
      field("vISSQN", "ISSQN Apurado", C4, 16.37, W, H),
    ],
  ],
  { suppressible: "nota4", rowSuppressible: { 1: "nota5-row", 2: "nota5-row" } },
);

const federal = build(
  "federal",
  "TRIBUTAÇÃO FEDERAL (EXCETO CBS)",
  17.02,
  1.3,
  [
    [
      field("vRetIRRF", "IRRF", C2, 17.02, W, H),
      field("vRetCP", "Contribuição Previdenciária - Retida", C3, 17.02, W, H),
      field("vRetCSLL", "Contribuições Sociais - Retidas", C4, 17.02, W, H),
    ],
    [
      field("vPis", "PIS - Débito Apuração Própria", C1, 17.67, W, H),
      field("vCofins", "COFINS - Débito Apuração Própria", C2, 17.67, W, H),
      field("tpRetPisCofins", "Descrição Contrib. Sociais - Retidas", C3, 17.67, W2, H, LIMITES.tpRetPisCofins),
    ],
  ],
  { rowSuppressible: { 1: "nota6-row" } },
);

const ibscbs = build("ibscbs", "TRIBUTAÇÃO IBS / CBS", 18.32, 2.58, [
  [
    field("cstClass", "CST / cClassTrib", C2, 18.32, W, H, LIMITES.cstClass),
    field("indOpLocal", "Indicador de Operação / Código IBGE Incidência / Município Incidência / Sigla UF", C3, 18.32, W2, H, LIMITES.indOpLocal),
  ],
  [
    field("exclRedBC", "Exclusões e Reduções da Base de Cálculo", C1, 18.96, W, H),
    field("vBCIbs", "Base de Cálculo Após Exclusões e Reduções", C2, 18.96, W, H),
    field("redAliq", "Red. Alíquota IBS / Red. Alíquota CBS", C3, 18.96, W, H),
    field("aliqIbs", "Alíquota - IBS UF / IBS Mun", C4, 18.96, W, H),
  ],
  [
    field("pAliqEfetMun", "Alíq. Efetiva Municipal - IBS", C1, 19.61, W, H),
    field("vIBSMun", "Valor Apurado Municipal - IBS", C2, 19.61, W, H),
    field("pAliqEfetUF", "Alíq. Efetiva Estadual - IBS", C3, 19.61, W, H),
    field("vIBSUF", "Valor Apurado Estadual - IBS", C4, 19.61, W, H),
  ],
  [
    field("vIBSTot", "Valor Total Apurado - IBS", C1, 20.26, W, H),
    field("pCBS", "Alíquota - CBS", C2, 20.26, W, H),
    field("pAliqEfetCBS", "Alíquota Efetiva - CBS", C3, 20.26, W, H),
    field("vCBS", "Valor Total Apurado - CBS", C4, 20.26, W, H),
  ],
]);

const emph: Extra = { emphasis: true };

const totais = build("totais", "VALOR TOTAL DA NFS-E", 20.9, 1.37, [
  [
    field("vServ", "VALOR DA OPERAÇÃO / SERVIÇO", C2, 20.9, W, 0.67, undefined, emph),
    field("vDescIncond", "Desconto Incondicionado", C3, 20.9, W, 0.67),
    field("vDescCond", "Desconto Condicionado", C4, 20.9, W, 0.67),
  ],
  [
    field("vTotalRet", "Total das Retenções (ISSQN / Federais)", C1, 21.59, W, 0.67),
    field("vLiq", "VALOR LÍQUIDO DA NFS-e", C2, 21.59, W, 0.67, undefined, emph),
    field("totIbsCbs", "Total do IBS/CBS", C3, 21.59, W, 0.67),
    field("vTotNF", "VALOR LÍQUIDO DA NFS-e + IBS/CBS", C4, 21.59, W, 0.67, undefined, { shaded: true, emphasis: true }),
  ],
]);

// Anexo I: o quadro de conteúdo vai de 22,68 até o canhoto (28,10); cresce conforme o item 2.3.
const infoCompl = build(
  "infoCompl",
  "INFORMAÇÕES COMPLEMENTARES",
  22.27,
  5.83,
  [[field("infoCompl", null, C1, 22.68, WF, 5.42, LIMITES.infoCompl, { growable: true, wrap: true })]],
  { growable: true },
);

const canhoto = build(
  "canhoto",
  null,
  28.1,
  0.67,
  [
    [
      f("canhotoData", "DATA CIENTIFICAÇÃO", C1, 28.1, W, 0.67, () => ""),
      f("canhotoAssinatura", "IDENTIFICAÇÃO E ASSINATURA", C2, 28.1, W, 0.67, () => ""),
      field("canhotNumChave", "Nº NFS-E / CHAVE NFS-E", C3, 28.1, W2, 0.67, LIMITES.canhotNumChave),
    ],
  ],
  { suppressible: "canhoto" },
);

export const DANFSE_NT008_V102: LayoutSpec = {
  page: { w: 21.0, h: 29.7 },
  area: { x: 0.3, y: 0.3, w: 20.4 },
  blocks: [cabecalho, identificacao, prestador, tomador, destinatario, intermediario, servico, issqn, federal, ibscbs, totais, infoCompl, canhoto],
};
