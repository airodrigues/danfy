// Derivado de wedigibrasil/notaas-danfse (MIT) — ver THIRD_PARTY_NOTICES.md
// Origem: src/types.ts @ 85a810d068d173b4b5546f6d92add76a28740fbf (DanfseData/DanfsePessoa/DanfsePrestador).
// Alterações: removidos qrCodeDataUri, cancelada, substituida e destinatarioIgualTomador; adicionados qrUrl,
// destinatarioModo, exibirMunicipioCabecalho, totaisAproximados, metadados e LIMITES (NT-008 v1.02, item 2.4.5).

/**
 * Tamanho máximo de exibição (coluna "Tam. do Campo" da NT-008 v1.02, item 2.4.5). Texto acima do limite é
 * truncado com "..." (limite − 3 caracteres + "..."). Reaproveitado pelo layout (Tarefa 10).
 */
export const LIMITES = {
  // Cabeçalho e identificação
  municipio: 37,
  chaveAcesso: 50,
  nNFSe: 13,
  nDPS: 15,
  serie: 5,
  tpEmit: 13,
  cStat: 40,
  finNFSe: 40,
  // Pessoas (prestador, tomador, destinatário, intermediário)
  doc: 40,
  IM: 15,
  fone: 20,
  xNome: 80,
  municipioUf: 37,
  ibgeCep: 21,
  endereco: 80,
  email: 80,
  opSimpNac: 40,
  regApTribSN: 80,
  // Serviço prestado
  codTrib: 14,
  cNBS: 12,
  localPrestacao: 42,
  // descCodTrib e xDescServ: sem limite de caracteres — ocupam a área disponível (layout/servico.ts).
  // Tributação municipal (ISSQN)
  tribISSQN: 21,
  localIncid: 42,
  regEspTrib: 27,
  tpImunidade: 40,
  tpSusp: 40,
  nProcesso: 30,
  tpBM: 40,
  tpRetISSQN: 25,
  // Tributação federal
  tpRetPisCofins: 35,
  // IBS/CBS
  cstClass: 12,
  indOpLocal: 56,
  // Informações complementares (só a parte variável; a linha de Totais Aproximados é fixa)
  infoCompl: 2000,
  // Canhoto
  canhotNumChave: 66,
} as const;

/** Dados de pessoa (prestador, tomador, destinatário, intermediário). Strings já formatadas e truncadas. */
export interface DanfsePessoa {
  /** CNPJ ou CPF formatado, ou NIF. */
  doc: string;
  IM: string;
  fone: string;
  xNome: string;
  /** "Município / UF" (nacional, pelo IBGE) ou "xCidade / xEstProvReg" (exterior). */
  municipioUf: string;
  /** "nnnnnnn / nn.nnn-nnn" (nacional) ou "- / cEndPost" (exterior). */
  ibgeCep: string;
  /** xLgr, nro, xCpl, xBairro. */
  endereco: string;
  email: string;
}

export interface DanfsePrestador extends DanfsePessoa {
  opSimpNac: string;
  regApTribSN: string;
}

/** Notas 2 e 3: informado; o destinatário é o próprio tomador (indDest = 0); ou não identificado. */
export type DestinatarioModo = "informado" | "proprio_tomador" | "nao_identificado";

export interface DocumentoMetadados {
  chave: string;
  numero: string;
  /** dCompet ISO (AAAA-MM-DD). */
  competencia: string;
  /** Só dígitos (CNPJ/CPF) ou NIF. */
  prestadorDoc: string;
  prestadorNome: string;
  tomadorDoc?: string;
  tomadorNome?: string;
  valorLiquidoCentavos?: bigint;
  tpAmb: 1 | 2;
}

export interface DanfseModel {
  // Cabeçalho
  municipio: string;
  exibirMunicipioCabecalho: boolean;
  cTribNac: string;
  ambGer: string;
  tpAmb: string;
  homologacao: boolean;
  qrUrl: string;

  // Dados da NFS-e
  chaveAcesso: string;
  nNFSe: string;
  dCompet: string;
  dhProc: string;
  nDPS: string;
  serie: string;
  dhEmi: string;
  tpEmit: string;
  cStat: string;
  finNFSe: string;

  // Pessoas
  prestador: DanfsePrestador;
  tomador: DanfsePessoa | null;
  destinatario: DanfsePessoa | null;
  destinatarioModo: DestinatarioModo;
  intermediario: DanfsePessoa | null;

  // Serviço prestado
  codTrib: string;
  cNBS: string;
  localPrestacao: string;
  descCodTrib: string;
  xDescServ: string;

  // Tributação municipal (ISSQN)
  issqnNaoSujeito: boolean;
  tribISSQN: string;
  localIncid: string;
  regEspTrib: string;
  tpImunidade: string;
  tpSusp: string;
  nProcesso: string;
  tpBM: string;
  calcBM: string;
  totDedRed: string;
  vDescIncondISSQN: string;
  vBC: string;
  pAliqAplic: string;
  tpRetISSQN: string;
  vISSQN: string;

  // Tributação federal (exceto CBS)
  vRetIRRF: string;
  vRetCP: string;
  vRetCSLL: string;
  exibirPisCofins: boolean;
  vPis: string;
  vCofins: string;
  tpRetPisCofins: string;

  // Tributação IBS/CBS
  cstClass: string;
  indOpLocal: string;
  exclRedBC: string;
  vBCIbs: string;
  redAliq: string;
  aliqIbs: string;
  pAliqEfetMun: string;
  vIBSMun: string;
  pAliqEfetUF: string;
  vIBSUF: string;
  vIBSTot: string;
  pCBS: string;
  pAliqEfetCBS: string;
  vCBS: string;

  // Valor total da NFS-e
  vServ: string;
  vDescIncond: string;
  vDescCond: string;
  vTotalRet: string;
  vLiq: string;
  totIbsCbs: string;
  vTotNF: string;

  // Informações complementares
  infoCompl: string;
  totaisAproximados: string;

  // Canhoto
  canhotNumChave: string;

  metadados: DocumentoMetadados;
}
