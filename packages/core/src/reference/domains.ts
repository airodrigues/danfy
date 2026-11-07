// Tabelas de domínio da NFS-e Nacional (leiaute 1.01). Valores e textos vêm das enumerações/documentação
// do XSD embutido (tiposSimples_v1.01.xsd; textos do conjunto mais novo, pr-20261020; os dois conjuntos
// têm as mesmas enumerações). Pontos de partida: domínios de wedigibrasil/notaas-danfse (MIT), ver
// THIRD_PARTY_NOTICES.md. Textos sem reescrita: só caixa, acento e ";" final normalizados.

export type DomainName =
  | "tpEmit"
  | "cStat"
  | "finNFSe"
  | "opSimpNac"
  | "regApTribSN"
  | "regEspTrib"
  | "tpImunidade"
  | "tpSusp"
  | "tpBM"
  | "tribISSQN"
  | "tpRetISSQN"
  | "tpRetPisCofins"
  | "ambGer"
  | "tpAmb";

/** DomainName -> simpleType do XSD que o define. */
export const DOMAIN_XSD_TYPE: Readonly<Record<DomainName, string>> = {
  tpEmit: "TSEmitenteDPS",
  cStat: "TStat",
  finNFSe: "TSRTCFinNFSe",
  opSimpNac: "TSOpSimpNac",
  regApTribSN: "TSRegimeApuracaoSimpNac",
  regEspTrib: "TSRegEspTrib",
  tpImunidade: "TSTipoImunidadeISSQN",
  tpSusp: "TSOpExigSuspensa",
  tpBM: "TBMISSQN",
  tribISSQN: "TSTribISSQN",
  tpRetISSQN: "TSTipoRetISSQN",
  tpRetPisCofins: "TSTipoRetPISCofins",
  ambGer: "TSAmbGeradorNFSe",
  tpAmb: "TSTipoAmbiente",
};

const DOMAINS: Readonly<Record<DomainName, Readonly<Record<string, string>>>> = {
  tpEmit: { "1": "Prestador", "2": "Tomador", "3": "Intermediário" },
  // Sem nenhum mapeamento para "cancelada": cancelamento é evento, não situação da NFS-e.
  cStat: {
    "100": "NFS-e Gerada",
    "102": "NFS-e de Decisão Judicial",
    "103": "NFS-e Avulsa",
    "107": "NFS-e MEI",
  },
  finNFSe: { "0": "NFS-e regular" },
  opSimpNac: {
    "1": "Não Optante",
    "2": "Optante - Microempreendedor Individual (MEI)",
    "3": "Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)",
  },
  regApTribSN: {
    "1": "Regime de apuração dos tributos federais e municipal pelo SN",
    "2": "Regime de apuração dos tributos federais pelo SN e ISSQN por fora do SN conforme respectiva legislação municipal do tributo",
    "3": "Regime de apuração dos tributos federais e municipal por fora do SN conforme respectivas legislações federal e municipal de cada tributo",
  },
  regEspTrib: {
    "0": "Nenhum",
    "1": "Ato Cooperado (Cooperativa)",
    "2": "Estimativa",
    "3": "Microempresa Municipal",
    "4": "Notário ou Registrador",
    "5": "Profissional Autônomo",
    "6": "Sociedade de Profissionais",
    "9": "Outros",
  },
  tpImunidade: {
    "0": "Imunidade (tipo não informado na nota de origem)",
    "1": "Patrimônio, renda ou serviços, uns dos outros (CF88, Art 150, VI, a)",
    "2": "Templos de qualquer culto (CF88, Art 150, VI, b)",
    "3": "Patrimônio, renda ou serviços dos partidos políticos, inclusive suas fundações, das entidades sindicais dos trabalhadores, das instituições de educação e de assistência social, sem fins lucrativos, atendidos os requisitos da lei (CF88, Art 150, VI, c)",
    "4": "Livros, jornais, periódicos e o papel destinado a sua impressão (CF88, Art 150, VI, d)",
    "5": "Fonogramas e videofonogramas musicais produzidos no Brasil contendo obras musicais ou literomusicais de autores brasileiros e/ou obras em geral interpretadas por artistas brasileiros bem como os suportes materiais ou arquivos digitais que os contenham, salvo na etapa de replicação industrial de mídias ópticas de leitura a laser. (CF88, Art 150, VI, e)",
  },
  tpSusp: {
    "1": "Exigibilidade Suspensa por Decisão Judicial",
    "2": "Exigibilidade Suspensa por Processo Administrativo",
  },
  // Os textos do XSD trazem marcadores de campo ('ppBM', 'vInfoBM', 'aliqDifBM'); mantidos como no XSD.
  tpBM: {
    "1": "Isenção",
    "2": "Redução da BC em 'ppBM' %",
    "3": "Redução da BC em R$ 'vInfoBM'",
    "4": "Alíquota Diferenciada de 'aliqDifBM' %",
  },
  tribISSQN: {
    "1": "Operação tributável",
    "2": "Imunidade",
    "3": "Exportação de serviço",
    "4": "Não Incidência",
  },
  tpRetISSQN: { "1": "Não Retido", "2": "Retido pelo Tomador", "3": "Retido pelo Intermediário" },
  tpRetPisCofins: {
    "0": "PIS/COFINS/CSLL Não Retidos",
    "1": "PIS/COFINS Retidos",
    "2": "PIS/COFINS Não Retidos",
    "3": "PIS/COFINS/CSLL Retidos",
    "4": "PIS/COFINS Retidos, CSLL Não Retido",
    "5": "PIS Retido, COFINS/CSLL Não Retido",
    "6": "COFINS Retido, PIS/CSLL Não Retido",
    "7": "PIS Não Retido, COFINS/CSLL Retidos",
    "8": "PIS/COFINS Não Retidos, CSLL Retido",
    "9": "COFINS Não Retido, PIS/CSLL Retidos",
  },
  ambGer: { "1": "Prefeitura", "2": "Sistema Nacional da NFS-e" },
  tpAmb: { "1": "Produção", "2": "Homologação" },
};

/**
 * Rótulos de exibição para códigos cujo texto no XSD cita nomes de campo ('ppBM', 'vInfoBM', 'aliqDifBM').
 * Códigos conferidos contra o XSD tpBM (TBMISSQN): 1 Isenção; 2 Redução da BC em %; 3 Redução da BC em R$;
 * 4 Alíquota Diferenciada.
 */
export const ROTULOS_EXIBICAO: Readonly<Partial<Record<DomainName, Readonly<Record<string, string>>>>> = {
  tpBM: {
    "1": "Isenção",
    "2": "Redução da BC em %",
    "3": "Redução da BC em R$",
    "4": "Alíquota Diferenciada",
  },
};

/** Texto do domínio como no XSD (sem o override de exibição). */
export function domainXsd(nome: DomainName, codigo: string): string | undefined {
  const t = DOMAINS[nome];
  return Object.hasOwn(t, codigo) ? t[codigo] : undefined;
}

export function domain(nome: DomainName, codigo: string): string | undefined {
  const o = ROTULOS_EXIBICAO[nome];
  if (o && Object.hasOwn(o, codigo)) return o[codigo];
  return domainXsd(nome, codigo);
}

/** Códigos conhecidos de um domínio. */
export function domainCodes(nome: DomainName): string[] {
  return Object.keys(DOMAINS[nome]);
}
