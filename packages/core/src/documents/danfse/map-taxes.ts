// Derivado de wedigibrasil/notaas-danfse (MIT) — ver THIRD_PARTY_NOTICES.md
// Origem: src/parser.ts @ 85a810d068d173b4b5546f6d92add76a28740fbf (regra de tpRetPisCofins/Nota 6 e leitura dos
// dois blocos IBSCBS). Alterações: centavos em bigint, Nota 12 (ausente → "-", 0.00 → "R$ 0,00"), blocos lidos
// separadamente (sem fusão por spread), totDedRed com vDR OU vCalcDR, cPais "BR" para localidade nacional.
//
// Serviço prestado, tributação municipal (ISSQN), federal, IBS/CBS e valor total (NT-008 v1.02, item 2.4.5,
// Notas 4, 6 e 12). Os dois blocos IBSCBS são lidos de seus caminhos próprios, sem fusão:
//   infNFSe/IBSCBS        — calculado pelo Sistema Nacional (localidade, valores, totais);
//   DPS/infDPS/IBSCBS     — declarado pelo emitente (cIndOp, indDest, CST/cClassTrib).

import { DASH, fmtMoney, sumCents } from "../../format/money.js";
import { truncate } from "../../format/text.js";
import { ufFromCMun } from "../../reference/ibge.js";
import { q } from "../../xml/query.js";
import { type DanfseModel, LIMITES } from "./model.js";
import { type Ctx, cents, descricao, first, juntar, money, orDash, pct, t, txt } from "./map-util.js";

export type TaxesSlice = Pick<
  DanfseModel,
  | "codTrib" | "cNBS" | "localPrestacao" | "descCodTrib" | "xDescServ"
  | "issqnNaoSujeito" | "tribISSQN" | "localIncid" | "regEspTrib" | "tpImunidade" | "tpSusp" | "nProcesso" | "tpBM"
  | "calcBM" | "totDedRed" | "vDescIncondISSQN" | "vBC" | "pAliqAplic" | "tpRetISSQN" | "vISSQN"
  | "vRetIRRF" | "vRetCP" | "vRetCSLL" | "exibirPisCofins" | "vPis" | "vCofins" | "tpRetPisCofins"
  | "cstClass" | "indOpLocal" | "exclRedBC" | "vBCIbs" | "redAliq" | "aliqIbs" | "pAliqEfetMun" | "vIBSMun"
  | "pAliqEfetUF" | "vIBSUF" | "vIBSTot" | "pCBS" | "pAliqEfetCBS" | "vCBS"
  | "vServ" | "vDescIncond" | "vDescCond" | "vTotalRet" | "vLiq" | "totIbsCbs" | "vTotNF"
>;

/** "nnnnnn" → "nn.nn.nn". */
const fmtCTribNac = (c: string) => (/^\d{6}$/.test(c) ? `${c.slice(0, 2)}.${c.slice(2, 4)}.${c.slice(4)}` : c);
/** NBS "nnnnnnnnn" → "n.nnnn.nn.nn" (NT 2.4.5). */
const fmtNbs = (c: string) =>
  /^\d{9}$/.test(c) ? `${c.slice(0, 1)}.${c.slice(1, 5)}.${c.slice(5, 7)}.${c.slice(7)}` : c;

/**
 * "Município / UF / País" (NT 2.4.5, Local da Prestação e Município de Incidência): país pelo código ISO de 2
 * letras; para localidade nacional (código IBGE), "BR".
 */
function localUfPais(nome: string | undefined, cMun: string | undefined, cPais: string | undefined): string {
  if (nome === undefined && cMun === undefined && cPais === undefined) return DASH;
  const uf = cMun ? ufFromCMun(cMun) : DASH;
  return `${nome ?? DASH} / ${uf} / ${cPais ?? (cMun ? "BR" : DASH)}`;
}

function servico({ nfse, dps }: Ctx) {
  const cServ = dps ? q(dps, "serv/cServ") : null;
  const cTribNac = t(cServ, "cTribNac");
  const cNBS = t(cServ, "cNBS");
  return {
    codTrib: cTribNac ? truncate(`${fmtCTribNac(cTribNac)} / ${orDash(t(cServ, "cTribMun"))}`, LIMITES.codTrib) : DASH,
    cNBS: cNBS ? truncate(fmtNbs(cNBS), LIMITES.cNBS) : DASH,
    localPrestacao: truncate(
      localUfPais(t(nfse, "xLocPrestacao"), t(dps, "serv/locPrest/cLocPrestacao"), t(dps, "serv/locPrest/cPaisPrestacao")),
      LIMITES.localPrestacao,
    ),
    // Sem truncar (NT-008 item 2.1: a quantidade de caracteres é sugestão; o "..." fica para o desenho, só quando
    // o texto não cabe na área disponível). O XSD já limita: 600 e 2000 caracteres.
    descCodTrib: orDash(t(nfse, "xTribMun") ?? t(nfse, "xTribNac")),
    xDescServ: orDash(t(cServ, "xDescServ")),
  };
}

/**
 * Dedução/redução da BC do ISSQN (NT 2.4.5, "vDR ou vCalcDR").
 *   Leiaute 2026-02-09: DPS/infDPS/valores/vDedRed/vDR, senão infNFSe/valores/vCalcDR.
 *   Leiaute 2026-10-20: DPS/infDPS/valores/vAjusteBC/vAjusteBCISSQN (valor padrão declarado), senão
 *   infNFSe/valores/vCalcAjusteBCISSQN (valor do ajuste calculado pelo Sistema Nacional).
 * Percentuais (pDR, pAjusteBCISSQN) não entram: o total é monetário e o valor calculado já os reflete.
 */
function deducaoIssqn({ nfse, dps }: Ctx): bigint | undefined {
  return cents(dps, "valores/vDedRed/vDR") ?? cents(nfse, "valores/vCalcDR") ??
    cents(dps, "valores/vAjusteBC/vAjusteBCISSQN") ?? cents(nfse, "valores/vCalcAjusteBCISSQN");
}

/**
 * Ajuste da BC do IBS/CBS (NT 2.4.5, "vCalcReeRepRes").
 *   Leiaute 2026-02-09: infNFSe/IBSCBS/valores/vCalcReeRepRes.
 *   Leiaute 2026-10-20: infNFSe/IBSCBS/valores/vCalcAjusteBCIBSCBS (reembolso/repasse/ressarcimento, sucessor de
 *   vCalcReeRepRes) + infNFSe/IBSCBS/valores/vCalcAjusteBCLocImoveis (ajuste de locação de imóveis, item 99.03).
 */
function ajusteBcIbsCbs(nfse: Element): bigint | undefined {
  const v = q(nfse, "IBSCBS/valores");
  return cents(v, "vCalcReeRepRes") ?? sumCents(cents(v, "vCalcAjusteBCIBSCBS"), cents(v, "vCalcAjusteBCLocImoveis"));
}

function issqn({ nfse, dps }: Ctx) {
  const tribMun = dps ? q(dps, "valores/trib/tribMun") : null;
  const valores = q(nfse, "valores");
  const tribISSQN = t(tribMun, "tribISSQN");
  return {
    // Nota 4: tribISSQN = 4 (não incidência) ou grupo tribMun ausente.
    issqnNaoSujeito: tribMun === null || tribISSQN === "4",
    tribISSQN: descricao("tribISSQN", tribISSQN, LIMITES.tribISSQN),
    localIncid: truncate(localUfPais(t(nfse, "xLocIncid"), t(nfse, "cLocIncid"), t(tribMun, "cPaisResult")),
      LIMITES.localIncid),
    regEspTrib: descricao("regEspTrib", t(dps, "prest/regTrib/regEspTrib"), LIMITES.regEspTrib),
    tpImunidade: descricao("tpImunidade", t(tribMun, "tpImunidade"), LIMITES.tpImunidade),
    tpSusp: descricao("tpSusp", t(tribMun, "exigSusp/tpSusp"), LIMITES.tpSusp),
    nProcesso: txt(t(tribMun, "exigSusp/nProcesso"), LIMITES.nProcesso),
    tpBM: descricao("tpBM", t(valores, "tpBM"), LIMITES.tpBM),
    calcBM: fmtMoney(cents(valores, "vCalcBM") ?? cents(tribMun, "BM/vRedBCBM")),
    totDedRed: fmtMoney(sumCents(deducaoIssqn({ nfse, dps }), ajusteBcIbsCbs(nfse))),
    vDescIncondISSQN: money(dps, "valores/vDescCondIncond/vDescIncond"),
    vBC: money(valores, "vBC"),
    pAliqAplic: pct(valores, "pAliqAplic"),
    tpRetISSQN: descricao("tpRetISSQN", t(tribMun, "tpRetISSQN"), LIMITES.tpRetISSQN),
    vISSQN: money(valores, "vISSQN"),
  };
}

/** Nota 6: com tpRetPisCofins = 1, Contribuições Sociais Retidas = CSLL + PIS + COFINS e PIS/COFINS = 0,00. */
function federal({ dps }: Ctx) {
  const tribFed = dps ? q(dps, "valores/trib/tribFed") : null;
  const tpRet = t(tribFed, "piscofins/tpRetPisCofins");
  const vPis = cents(tribFed, "piscofins/vPis");
  const vCofins = cents(tribFed, "piscofins/vCofins");
  const vRetCSLL = cents(tribFed, "vRetCSLL");
  const retido = tpRet === "1";
  const dCompet = t(dps, "dCompet");
  return {
    vRetIRRF: money(tribFed, "vRetIRRF"),
    vRetCP: money(tribFed, "vRetCP"),
    vRetCSLL: fmtMoney(retido ? sumCents(vRetCSLL, vPis, vCofins) : vRetCSLL),
    // Nota 6: linha impressa só para competência até 31/12/2026.
    exibirPisCofins: dCompet === undefined || dCompet < "2027-01-01",
    vPis: fmtMoney(retido ? 0n : vPis),
    vCofins: fmtMoney(retido ? 0n : vCofins),
    tpRetPisCofins: descricao("tpRetPisCofins", tpRet, LIMITES.tpRetPisCofins),
  };
}

function ibsCbs({ nfse, dps }: Ctx) {
  const ib = q(nfse, "IBSCBS");
  const ibDps = dps ? q(dps, "IBSCBS") : null;
  const val = ib ? q(ib, "valores") : null;
  const tot = ib ? q(ib, "totCIBS") : null;
  const tribDps = ibDps ? q(ibDps, "valores/trib") : null;
  const cst = first(tribDps, "gIBSCBS/CST", "CST");
  const cClass = first(tribDps, "gIBSCBS/cClassTrib", "cClassTrib");
  const cLoc = t(ib, "cLocalidadeIncid");
  const pc = dps ? q(dps, "valores/trib/tribFed/piscofins") : null;
  const exclRedBC = sumCents(
    cents(dps, "valores/vDescCondIncond/vDescIncond"),
    ajusteBcIbsCbs(nfse),
    cents(nfse, "valores/vISSQN"),
    cents(pc, "vPis"),
    cents(pc, "vCofins"),
  );
  const indOp = [t(ibDps, "cIndOp"), cLoc, t(ib, "xLocalidadeIncid"), cLoc ? ufFromCMun(cLoc) : undefined];
  return {
    cstClass: truncate(juntar([orDash(cst), orDash(cClass)]), LIMITES.cstClass),
    indOpLocal: truncate(juntar(indOp.map(orDash)), LIMITES.indOpLocal),
    exclRedBC: fmtMoney(exclRedBC),
    vBCIbs: money(val, "vBC"),
    // Campos compostos (Nota 12): "-" quando todas as partes forem "-".
    redAliq: juntar([pct(val, "uf/pRedAliqUF"), pct(val, "mun/pRedAliqMun"), pct(val, "fed/pRedAliqCBS")]),
    aliqIbs: juntar([pct(val, "uf/pIBSUF"), pct(val, "mun/pIBSMun")]),
    pAliqEfetMun: pct(val, "mun/pAliqEfetMun"),
    vIBSMun: money(tot, "gIBS/gIBSMunTot/vIBSMun"),
    pAliqEfetUF: pct(val, "uf/pAliqEfetUF"),
    vIBSUF: money(tot, "gIBS/gIBSUFTot/vIBSUF"),
    vIBSTot: money(tot, "gIBS/vIBSTot"),
    pCBS: pct(val, "fed/pCBS"),
    pAliqEfetCBS: pct(val, "fed/pAliqEfetCBS"),
    vCBS: money(tot, "gCBS/vCBS"),
    totIbsCbs: fmtMoney(sumCents(cents(tot, "gIBS/vIBSTot"), cents(tot, "gCBS/vCBS"))),
    vTotNF: money(tot, "vTotNF"),
  };
}

function totais({ nfse, dps }: Ctx) {
  return {
    vServ: money(dps, "valores/vServPrest/vServ"),
    vDescIncond: money(dps, "valores/vDescCondIncond/vDescIncond"),
    vDescCond: money(dps, "valores/vDescCondIncond/vDescCond"),
    vTotalRet: money(nfse, "valores/vTotalRet"),
    vLiq: money(nfse, "valores/vLiq"),
  };
}

export function mapTaxes(ctx: Ctx): TaxesSlice {
  return { ...servico(ctx), ...issqn(ctx), ...federal(ctx), ...ibsCbs(ctx), ...totais(ctx) };
}
