// Cabeçalho e Dados da NFS-e (NT-008 v1.02, itens 2.4.3 e 2.4.5).

import { DASH } from "../../format/money.js";
import { fmtDate, fmtDateTime, truncate } from "../../format/text.js";
import { type DanfseModel, LIMITES } from "./model.js";
import { type Ctx, descricao, first, t, txt } from "./map-util.js";

/** Consulta pública de produção (NT-008 v1.02, item 2.4.3). */
export const QR_URL_BASE = "https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=";
/**
 * Consulta pública da produção restrita (tpAmb = 2). A NT-008 só cita o endereço de produção, mas uma NFS-e de
 * produção restrita só existe no portal da produção restrita: apontar o QR para a produção dá "não encontrada".
 */
export const QR_URL_BASE_PRODUCAO_RESTRITA = "https://www.producaorestrita.nfse.gov.br/ConsultaPublica/?tpc=1&chave=";

export type HeaderSlice = Pick<
  DanfseModel,
  | "municipio" | "exibirMunicipioCabecalho" | "cTribNac" | "ambGer" | "tpAmb" | "homologacao" | "qrUrl"
  | "chaveAcesso" | "nNFSe" | "dCompet" | "dhProc" | "nDPS" | "serie" | "dhEmi" | "tpEmit" | "cStat" | "finNFSe"
  | "canhotNumChave"
>;

/** Id da infNFSe sem o prefixo "NFS". */
export function chaveDe(infNFSe: Element): string {
  const id = infNFSe.getAttribute("Id") ?? "";
  return id.startsWith("NFS") ? id.slice(3) : id || DASH;
}

export function mapHeader({ nfse, dps }: Ctx): HeaderSlice {
  const chave = chaveDe(nfse);
  const cTribNac = t(dps, "serv/cServ/cTribNac");
  const xLocEmi = t(nfse, "xLocEmi");
  const uf = t(nfse, "emit/enderNac/UF");
  const tpAmb = t(dps, "tpAmb");
  const nNFSe = txt(t(nfse, "nNFSe"), LIMITES.nNFSe);

  return {
    municipio: xLocEmi ? truncate(`Município: ${xLocEmi} / ${uf ?? DASH}`, LIMITES.municipio) : DASH,
    // Item do código de tributação nacional = os dois primeiros dígitos de cTribNac.
    exibirMunicipioCabecalho: cTribNac?.slice(0, 2) !== "99",
    cTribNac: cTribNac ?? DASH,
    ambGer: descricao("ambGer", t(nfse, "ambGer"), Infinity),
    tpAmb: descricao("tpAmb", tpAmb, Infinity),
    homologacao: tpAmb === "2",
    qrUrl: (tpAmb === "2" ? QR_URL_BASE_PRODUCAO_RESTRITA : QR_URL_BASE) + chave,
    chaveAcesso: truncate(chave, LIMITES.chaveAcesso),
    nNFSe,
    dCompet: fmtDate(t(dps, "dCompet")),
    dhProc: fmtDateTime(t(nfse, "dhProc")),
    nDPS: txt(t(dps, "nDPS"), LIMITES.nDPS),
    serie: txt(t(dps, "serie"), LIMITES.serie),
    dhEmi: fmtDateTime(t(dps, "dhEmi")),
    tpEmit: descricao("tpEmit", t(dps, "tpEmit"), LIMITES.tpEmit),
    cStat: descricao("cStat", t(nfse, "cStat"), LIMITES.cStat),
    // Leiaute 2026-02-09: DPS/infDPS/IBSCBS/finNFSe; leiaute 2026-10-20: DPS/infDPS/finNFSe.
    finNFSe: descricao("finNFSe", first(dps, "IBSCBS/finNFSe", "finNFSe"), LIMITES.finNFSe),
    canhotNumChave: truncate(`${nNFSe} / ${chave}`, LIMITES.canhotNumChave),
  };
}
