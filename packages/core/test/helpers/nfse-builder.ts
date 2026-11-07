// Gera NFS-e sintéticas (leiaute 1.01, conjunto de esquemas 2026-02-09) com a mesma estrutura das notas reais:
// dois blocos IBSCBS (infNFSe e DPS/infDPS), emit com enderNac, DPS/prest só com CNPJ + regTrib,
// toma/end/endNac com xLgr/nro/xBairro em end. Dados fictícios. A assinatura é um marcador estrutural.

import { detectDocument } from "../../src/detect.js";
import { loadXml } from "../../src/xml/load.js";

export interface EnderecoOpts {
  nac?: { cMun: string; CEP: string };
  ext?: { cPais: string; cEndPost: string; xCidade: string; xEstProvReg: string };
  xLgr: string;
  nro: string;
  xCpl?: string;
  xBairro: string;
}

export interface PessoaOpts {
  CNPJ?: string;
  CPF?: string;
  NIF?: string;
  cNaoNIF?: string;
  IM?: string;
  xNome?: string;
  end?: EnderecoOpts;
  fone?: string;
  email?: string;
}

export interface NfseFixtureOpts {
  /**
   * Conjunto de esquemas: "2026-02-09" (padrão, notas de produção) ou "2026-10-20" (produção restrita/homologação):
   * finNFSe em infDPS, cNBS antes de xDescServ, vAjusteBC no lugar de vDedRed, CST/cClassTrib direto em
   * IBSCBS/valores/trib e vCalcAjusteBC* no lugar de vCalcDR/vCalcReeRepRes. Campos de um conjunto são ignorados no outro.
   */
  leiaute: "2026-02-09" | "2026-10-20";
  chave: string;
  tpAmb: "1" | "2";
  ambGer: "1" | "2";
  cStat: string;
  tpEmit: string;
  finNFSe: string;
  nNFSe: string;
  nDPS: string;
  serie: string;
  dhProc: string;
  dhEmi: string;
  dCompet: string;
  xLocEmi: string;
  xLocPrestacao: string;
  cLocIncid?: string;
  xLocIncid?: string;
  xTribNac: string;
  xTribMun?: string;
  emit: { CNPJ: string; IM?: string; xNome: string; fone?: string; email?: string } & {
    end: { xLgr: string; nro: string; xCpl?: string; xBairro: string; cMun: string; UF: string; CEP: string };
  };
  prest: PessoaOpts;
  regTrib: { opSimpNac: string; regApTribSN?: string; regEspTrib: string };
  toma: PessoaOpts | null;
  interm: PessoaOpts | null;
  chSubstda?: string;
  cLocPrestacao?: string;
  cPaisPrestacao?: string;
  cTribNac: string;
  cTribMun?: string;
  xDescServ: string;
  cNBS?: string;
  cObra?: string;
  idAtvEvt?: string;
  infoCompl: { idDocTec?: string; docRef?: string; xPed?: string; xItemPed?: string; xInfComp?: string } | null;
  vServ: string;
  vDescIncond?: string;
  vDescCond?: string;
  vDR?: string;
  /** Leiaute 2026-10-20: DPS/infDPS/valores/vAjusteBC/vAjusteBCISSQN. */
  vAjusteBCISSQN?: string;
  /** null omite o grupo tribMun (estrutura fora do XSD, usada só no teste da Nota 4). */
  tribMun: {
    tribISSQN: string;
    cPaisResult?: string;
    tpImunidade?: string;
    exigSusp?: { tpSusp: string; nProcesso: string };
    BM?: { nBM: string; vRedBCBM: string };
    tpRetISSQN: string;
  } | null;
  tribFed: {
    piscofins?: { CST: string; vPis?: string; vCofins?: string; tpRetPisCofins?: string };
    vRetCP?: string;
    vRetIRRF?: string;
    vRetCSLL?: string;
  } | null;
  /** null omite totTrib (fora do XSD); "indTotTrib" usa a opção sem valores. */
  totTrib:
    | { vTotTribFed: string; vTotTribEst: string; vTotTribMun: string }
    | { pTotTribFed: string; pTotTribEst: string; pTotTribMun: string }
    | { pTotTribSN: string }
    | "indTotTrib"
    | null;
  valoresNFSe: {
    vCalcDR?: string;
    /** Leiaute 2026-10-20. */
    vCalcAjusteBCISSQN?: string;
    tpBM?: string;
    vCalcBM?: string;
    vBC?: string;
    pAliqAplic?: string;
    vISSQN?: string;
    vTotalRet?: string;
    vLiq: string;
  };
  xOutInf?: string;
  /** Bloco IBSCBS calculado (infNFSe/IBSCBS). */
  ibscbs: {
    cLocalidadeIncid: string;
    xLocalidadeIncid: string;
    vBC: string;
    vCalcReeRepRes?: string;
    /** Leiaute 2026-10-20. */
    vCalcAjusteBCLocImoveis?: string;
    vCalcAjusteBCIBSCBS?: string;
    pIBSUF: string;
    pRedAliqUF?: string;
    pAliqEfetUF: string;
    pIBSMun: string;
    pRedAliqMun?: string;
    pAliqEfetMun: string;
    pCBS: string;
    pRedAliqCBS?: string;
    pAliqEfetCBS: string;
    vTotNF: string;
    vIBSTot: string;
    vIBSUF: string;
    vIBSMun: string;
    vCBS: string;
  } | null;
  /** Bloco IBSCBS declarado (DPS/infDPS/IBSCBS). */
  ibscbsDps: {
    indFinal?: string;
    cIndOp: string;
    indDest: string;
    dest?: PessoaOpts;
    inscImobFisc?: string;
    CST: string;
    cClassTrib: string;
  } | null;
}

export const NFSE_DEFAULTS: NfseFixtureOpts = {
  leiaute: "2026-02-09",
  chave: "35503082123456780001950000000000012326100000000001",
  tpAmb: "1",
  ambGer: "2",
  cStat: "100",
  tpEmit: "1",
  finNFSe: "0",
  nNFSe: "123",
  nDPS: "45",
  serie: "1",
  dhProc: "2026-10-23T14:47:17-03:00",
  dhEmi: "2026-10-23T14:40:05-03:00",
  dCompet: "2026-10-23",
  xLocEmi: "São Paulo",
  xLocPrestacao: "São Paulo",
  cLocIncid: "3550308",
  xLocIncid: "São Paulo",
  xTribNac: "Lubrificação, limpeza, lustração, revisão, carga e recarga, conserto, restauração",
  emit: {
    CNPJ: "12345678000195",
    xNome: "OFICINA EXEMPLO SERVICOS LTDA",
    fone: "1133334444",
    email: "contato@exemplo.com.br",
    end: { xLgr: "RUA DAS FLORES", nro: "100", xBairro: "CENTRO", cMun: "3550308", UF: "SP", CEP: "01310100" },
  },
  prest: { CNPJ: "12345678000195" },
  regTrib: { opSimpNac: "1", regEspTrib: "0" },
  toma: {
    CNPJ: "98765432000198",
    xNome: "CLIENTE EXEMPLO COMERCIO LTDA",
    end: { nac: { cMun: "3505708", CEP: "06454000" }, xLgr: "AVENIDA BRASIL", nro: "2000", xBairro: "ALPHAVILLE" },
    fone: "1155556666",
  },
  interm: null,
  cLocPrestacao: "3550308",
  cTribNac: "140101",
  xDescServ: "Revisão completa do veículo conforme orçamento aprovado",
  cNBS: "120012100",
  infoCompl: { xPed: "PED-778", xInfComp: "Serviço executado na sede do prestador" },
  vServ: "1000.00",
  tribMun: { tribISSQN: "1", tpRetISSQN: "1" },
  tribFed: {
    piscofins: { CST: "01", vPis: "6.50", vCofins: "30.00", tpRetPisCofins: "2" },
    vRetCSLL: "10.00",
  },
  totTrib: { vTotTribFed: "79.45", vTotTribEst: "0.00", vTotTribMun: "21.37" },
  valoresNFSe: { vBC: "1000.00", pAliqAplic: "2.00", vISSQN: "20.00", vLiq: "1000.00" },
  ibscbs: {
    cLocalidadeIncid: "3550308",
    xLocalidadeIncid: "São Paulo",
    vBC: "943.50",
    vCalcReeRepRes: "0.00",
    pIBSUF: "0.10",
    pAliqEfetUF: "0.10",
    pIBSMun: "0.00",
    pAliqEfetMun: "0.00",
    pCBS: "0.90",
    pAliqEfetCBS: "0.90",
    vTotNF: "1009.43",
    vIBSTot: "0.94",
    vIBSUF: "0.94",
    vIBSMun: "0.00",
    vCBS: "8.49",
  },
  ibscbsDps: { indFinal: "0", cIndOp: "100301", indDest: "0", CST: "000", cClassTrib: "000001" },
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const el = (name: string, v: string | undefined) => (v === undefined ? "" : `<${name}>${esc(v)}</${name}>`);
const grp = (name: string, inner: string) => (inner ? `<${name}>${inner}</${name}>` : "");

function endereco(e: EnderecoOpts | undefined): string {
  if (!e) return "";
  const loc = e.nac
    ? grp("endNac", el("cMun", e.nac.cMun) + el("CEP", e.nac.CEP))
    : e.ext
      ? grp(
          "endExt",
          el("cPais", e.ext.cPais) + el("cEndPost", e.ext.cEndPost) + el("xCidade", e.ext.xCidade) +
            el("xEstProvReg", e.ext.xEstProvReg),
        )
      : "";
  return grp("end", loc + el("xLgr", e.xLgr) + el("nro", e.nro) + el("xCpl", e.xCpl) + el("xBairro", e.xBairro));
}

function pessoa(p: PessoaOpts, comIM = true): string {
  return (
    el("CNPJ", p.CNPJ) + el("CPF", p.CPF) + el("NIF", p.NIF) + el("cNaoNIF", p.cNaoNIF) +
    (comIM ? el("IM", p.IM) : "") + el("xNome", p.xNome) + endereco(p.end) + el("fone", p.fone) +
    el("email", p.email)
  );
}

function totTrib(t: NfseFixtureOpts["totTrib"]): string {
  if (t === null) return "";
  if (t === "indTotTrib") return grp("totTrib", el("indTotTrib", "0"));
  if ("pTotTribSN" in t) return grp("totTrib", el("pTotTribSN", t.pTotTribSN));
  if ("vTotTribFed" in t) {
    return grp("totTrib", grp("vTotTrib", el("vTotTribFed", t.vTotTribFed) + el("vTotTribEst", t.vTotTribEst) +
      el("vTotTribMun", t.vTotTribMun)));
  }
  return grp("totTrib", grp("pTotTrib", el("pTotTribFed", t.pTotTribFed) + el("pTotTribEst", t.pTotTribEst) +
    el("pTotTribMun", t.pTotTribMun)));
}

const SIGNATURE =
  '<Signature xmlns="http://www.w3.org/2000/09/xmldsig#"><SignedInfo>' +
  '<CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/>' +
  '<SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/>' +
  '<Reference URI="#NFS"><Transforms><Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/>' +
  '</Transforms><DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/><DigestValue>AAAA</DigestValue>' +
  "</Reference></SignedInfo><SignatureValue>AAAA</SignatureValue></Signature>";

export function buildNfseXml(o: Partial<NfseFixtureOpts> = {}): string {
  const x: NfseFixtureOpts = { ...NFSE_DEFAULTS, ...o };
  const B = x.leiaute === "2026-10-20";
  const soA = (s: string | undefined) => (B ? undefined : s);
  const soB = (s: string | undefined) => (B ? s : undefined);
  const v = x.valoresNFSe;
  const ib = x.ibscbs;
  const d = x.ibscbsDps;
  const tm = x.tribMun;
  const tf = x.tribFed;
  const pc = tf?.piscofins;
  const ic = x.infoCompl;
  const dpsId = `DPS${x.chave.slice(0, 7)}2${x.emit.CNPJ}${x.serie.padStart(5, "0")}${x.nDPS.padStart(15, "0")}`;

  const infNFSe =
    el("xLocEmi", x.xLocEmi) + el("xLocPrestacao", x.xLocPrestacao) + el("nNFSe", x.nNFSe) +
    el("cLocIncid", x.cLocIncid) + el("xLocIncid", x.xLocIncid) + el("xTribNac", x.xTribNac) +
    el("xTribMun", x.xTribMun) + el("verAplic", "SefinNac_Pre_1.0") + el("ambGer", x.ambGer) +
    el("tpEmis", "1") + el("procEmi", "1") + el("cStat", x.cStat) + el("dhProc", x.dhProc) + el("nDFSe", "999") +
    grp("emit", el("CNPJ", x.emit.CNPJ) + el("IM", x.emit.IM) + el("xNome", x.emit.xNome) +
      grp("enderNac", el("xLgr", x.emit.end.xLgr) + el("nro", x.emit.end.nro) + el("xCpl", x.emit.end.xCpl) +
        el("xBairro", x.emit.end.xBairro) + el("cMun", x.emit.end.cMun) + el("UF", x.emit.end.UF) +
        el("CEP", x.emit.end.CEP)) +
      el("fone", x.emit.fone) + el("email", x.emit.email)) +
    grp("valores", el("vCalcDR", soA(v.vCalcDR)) + el("vCalcAjusteBCISSQN", soB(v.vCalcAjusteBCISSQN)) + el("tpBM", v.tpBM) + el("vCalcBM", v.vCalcBM) + el("vBC", v.vBC) +
      el("pAliqAplic", v.pAliqAplic) + el("vISSQN", v.vISSQN) + el("vTotalRet", v.vTotalRet) + el("vLiq", v.vLiq)) +
    el("xOutInf", x.xOutInf) +
    (ib
      ? grp("IBSCBS", el("cLocalidadeIncid", ib.cLocalidadeIncid) + el("xLocalidadeIncid", ib.xLocalidadeIncid) +
          grp("valores", el("vBC", ib.vBC) + el("vCalcReeRepRes", soA(ib.vCalcReeRepRes)) +
            el("vCalcAjusteBCLocImoveis", soB(ib.vCalcAjusteBCLocImoveis)) + el("vCalcAjusteBCIBSCBS", soB(ib.vCalcAjusteBCIBSCBS)) +
            grp("uf", el("pIBSUF", ib.pIBSUF) + el("pRedAliqUF", ib.pRedAliqUF) + el("pAliqEfetUF", ib.pAliqEfetUF)) +
            grp("mun", el("pIBSMun", ib.pIBSMun) + el("pRedAliqMun", ib.pRedAliqMun) +
              el("pAliqEfetMun", ib.pAliqEfetMun)) +
            grp("fed", el("pCBS", ib.pCBS) + el("pRedAliqCBS", ib.pRedAliqCBS) + el("pAliqEfetCBS", ib.pAliqEfetCBS))) +
          grp("totCIBS", el("vTotNF", ib.vTotNF) +
            grp("gIBS", el("vIBSTot", ib.vIBSTot) + grp("gIBSUFTot", el("vIBSUF", ib.vIBSUF)) +
              grp("gIBSMunTot", el("vIBSMun", ib.vIBSMun))) +
            grp("gCBS", el("vCBS", ib.vCBS))))
      : "");

  const serv =
    grp("locPrest", el("cLocPrestacao", x.cLocPrestacao) + el("cPaisPrestacao", x.cPaisPrestacao)) +
    grp("cServ", el("cTribNac", x.cTribNac) + el("cTribMun", x.cTribMun) +
      (B ? el("cNBS", x.cNBS) + el("xDescServ", x.xDescServ) : el("xDescServ", x.xDescServ) + el("cNBS", x.cNBS))) +
    grp("obra", el("cObra", x.cObra)) +
    (x.idAtvEvt
      ? grp("atvEvento", el("xNome", "Evento") + el("dtIni", "2026-10-01") + el("dtFim", "2026-10-02") +
          el("idAtvEvt", x.idAtvEvt))
      : "") +
    (ic
      ? grp("infoCompl", el("idDocTec", ic.idDocTec) + el("docRef", ic.docRef) + el("xPed", ic.xPed) +
          grp("gItemPed", el("xItemPed", ic.xItemPed)) + el("xInfComp", ic.xInfComp))
      : "");

  const valores =
    grp("vServPrest", el("vServ", x.vServ)) +
    grp("vDescCondIncond", el("vDescIncond", x.vDescIncond) + el("vDescCond", x.vDescCond)) +
    grp("vDedRed", el("vDR", soA(x.vDR))) +
    grp("vAjusteBC", el("vAjusteBCISSQN", soB(x.vAjusteBCISSQN))) +
    grp("trib",
      (tm
        ? grp("tribMun", el("tribISSQN", tm.tribISSQN) + el("cPaisResult", tm.cPaisResult) +
            el("tpImunidade", tm.tpImunidade) +
            (tm.exigSusp ? grp("exigSusp", el("tpSusp", tm.exigSusp.tpSusp) + el("nProcesso", tm.exigSusp.nProcesso)) : "") +
            (tm.BM ? grp("BM", el("nBM", tm.BM.nBM) + el("vRedBCBM", tm.BM.vRedBCBM)) : "") +
            el("tpRetISSQN", tm.tpRetISSQN))
        : "") +
      (tf
        ? grp("tribFed",
            (pc ? grp("piscofins", el("CST", pc.CST) + el("vPis", pc.vPis) + el("vCofins", pc.vCofins) +
              el("tpRetPisCofins", pc.tpRetPisCofins)) : "") +
            el("vRetCP", tf.vRetCP) + el("vRetIRRF", tf.vRetIRRF) + el("vRetCSLL", tf.vRetCSLL))
        : "") +
      totTrib(x.totTrib));

  const ibsDps = d
    ? grp("IBSCBS", el("finNFSe", soA(x.finNFSe)) + el("indFinal", d.indFinal) + el("cIndOp", d.cIndOp) +
        el("indDest", d.indDest) + (d.dest ? grp("dest", pessoa(d.dest, false)) : "") +
        (d.inscImobFisc && !B ? grp("imovel", el("inscImobFisc", d.inscImobFisc) + el("cCIB", "12345678")) : "") +
        grp("valores", grp("trib", B
          ? el("CST", d.CST) + el("cClassTrib", d.cClassTrib)
          : grp("gIBSCBS", el("CST", d.CST) + el("cClassTrib", d.cClassTrib)))))
    : "";

  const infDPS =
    el("tpAmb", x.tpAmb) + el("dhEmi", x.dhEmi) + el("verAplic", "EmissorWeb_1.0") + el("serie", x.serie) +
    el("nDPS", x.nDPS) + el("dCompet", x.dCompet) + el("tpEmit", x.tpEmit) + el("finNFSe", soB(x.finNFSe)) + el("cLocEmi", x.emit.end.cMun) +
    (x.chSubstda ? grp("subst", el("chSubstda", x.chSubstda) + el("cMotivo", "01")) : "") +
    grp("prest", pessoa(x.prest) + grp("regTrib", el("opSimpNac", x.regTrib.opSimpNac) +
      el("regApTribSN", x.regTrib.regApTribSN) + el("regEspTrib", x.regTrib.regEspTrib))) +
    (x.toma ? grp("toma", pessoa(x.toma)) : "") +
    (x.interm ? grp("interm", pessoa(x.interm)) : "") +
    grp("serv", serv) + grp("valores", valores) + ibsDps;

  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    `<NFSe xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.01"><infNFSe Id="NFS${x.chave}">${infNFSe}` +
    `<DPS versao="1.01"><infDPS Id="${dpsId}">${infDPS}</infDPS></DPS></infNFSe>${SIGNATURE}</NFSe>`
  );
}

/** infNFSe da NFS-e sintética, pronto para mapDanfse. */
export function buildInfNFSe(o: Partial<NfseFixtureOpts> = {}): Element {
  return detectDocument(loadXml(buildNfseXml(o), { maxBytes: 1_048_576 })).infNFSe;
}
