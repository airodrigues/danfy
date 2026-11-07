// Prestador, tomador, destinatário e intermediário (NT-008 v1.02, item 2.4.5 e Notas 2 e 3).

import { DASH } from "../../format/money.js";
import { fmtDoc, truncate } from "../../format/text.js";
import { getMunicipio, ufFromCMun } from "../../reference/ibge.js";
import { q } from "../../xml/query.js";
import { type DanfseModel, type DanfsePessoa, type DanfsePrestador, type DestinatarioModo, LIMITES } from "./model.js";
import { type Ctx, descricao, t, txt } from "./map-util.js";

export type PartiesSlice = Pick<
  DanfseModel,
  "prestador" | "tomador" | "destinatario" | "destinatarioModo" | "intermediario"
>;

/** CEP no formato da NT (item 2.4.5, "nn.nnn-nnn"). */
export function fmtCepNt(cep: string): string {
  const d = cep.replace(/\D/g, "");
  return d.length === 8 ? `${d.slice(0, 2)}.${d.slice(2, 5)}-${d.slice(5)}` : cep;
}

interface Endereco {
  cMun?: string;
  CEP?: string;
  ext?: Element;
  linha: Element;
}

const municipioUf = (cMun: string) => `${getMunicipio(cMun)?.nome ?? cMun} / ${ufFromCMun(cMun)}`;

/** "Município / UF" e "Código IBGE / CEP"; exterior: "xCidade / xEstProvReg" e "- / cEndPost". */
function local(e: Endereco | null): Pick<DanfsePessoa, "municipioUf" | "ibgeCep" | "endereco"> {
  if (!e) return { municipioUf: DASH, ibgeCep: DASH, endereco: DASH };
  let mun = DASH;
  let ibgeCep = DASH;
  if (e.cMun) {
    mun = municipioUf(e.cMun);
    ibgeCep = `${e.cMun} / ${e.CEP ? fmtCepNt(e.CEP) : DASH}`;
  } else if (e.ext) {
    const cidade = t(e.ext, "xCidade");
    const prov = t(e.ext, "xEstProvReg");
    mun = cidade ? (prov ? `${cidade} / ${prov}` : cidade) : DASH;
    ibgeCep = `${DASH} / ${t(e.ext, "cEndPost") ?? DASH}`;
  }
  const partes = ["xLgr", "nro", "xCpl", "xBairro"].map((p) => t(e.linha, p)).filter((v) => v !== undefined);
  return {
    municipioUf: truncate(mun, LIMITES.municipioUf),
    ibgeCep: truncate(ibgeCep, LIMITES.ibgeCep),
    endereco: txt(partes.length ? partes.join(", ") : undefined, LIMITES.endereco),
  };
}

/** Endereço de TCInfoPessoa/TCRTCInfoDest: end/{endNac|endExt} + end/{xLgr,nro,xCpl,xBairro}. */
function enderecoPessoa(el: Element): Endereco | null {
  const end = q(el, "end");
  if (!end) return null;
  return { cMun: t(end, "endNac/cMun"), CEP: t(end, "endNac/CEP"), ext: q(end, "endExt") ?? undefined, linha: end };
}

/** Endereço do emitente: emit/enderNac/{xLgr,nro,xCpl,xBairro,cMun,UF,CEP}. */
function enderecoEmit(emit: Element): Endereco | null {
  const e = q(emit, "enderNac");
  return e ? { cMun: t(e, "cMun"), CEP: t(e, "CEP"), linha: e } : null;
}

function pessoa(el: Element): DanfsePessoa {
  return {
    doc: txt(orUndef(fmtDoc(el)), LIMITES.doc),
    IM: txt(t(el, "IM"), LIMITES.IM),
    fone: txt(t(el, "fone"), LIMITES.fone),
    xNome: txt(t(el, "xNome"), LIMITES.xNome),
    ...local(enderecoPessoa(el)),
    email: txt(t(el, "email"), LIMITES.email),
  };
}

const orUndef = (s: string) => (s === DASH ? undefined : s);
const digits = (s: string | undefined) => s?.replace(/\D/g, "");

/**
 * Prestador: DPS/infDPS/prest. As NFS-e reais trazem em prest só o documento e regTrib; nome, endereço, fone e
 * e-mail vêm então de infNFSe/emit, desde que o emitente seja o próprio prestador (mesmo documento).
 */
function prestador({ nfse, dps }: Ctx): DanfsePrestador {
  const prest = dps ? q(dps, "prest") : null;
  const emit = q(nfse, "emit");
  const docPrest = prest ? (t(prest, "CNPJ") ?? t(prest, "CPF") ?? t(prest, "NIF")) : undefined;
  const docEmit = emit ? (t(emit, "CNPJ") ?? t(emit, "CPF")) : undefined;
  const usaEmit = emit !== null && (docPrest === undefined || digits(docPrest) === digits(docEmit));
  const de = (path: string) => t(prest, path) ?? (usaEmit ? t(emit, path) : undefined);
  const end = (prest && enderecoPessoa(prest)) ?? (usaEmit && emit ? enderecoEmit(emit) : null);
  return {
    doc: txt(orUndef(fmtDoc(prest && docPrest ? prest : usaEmit ? emit : null)), LIMITES.doc),
    IM: txt(de("IM"), LIMITES.IM),
    fone: txt(de("fone"), LIMITES.fone),
    xNome: txt(de("xNome"), LIMITES.xNome),
    ...local(end),
    email: txt(de("email"), LIMITES.email),
    opSimpNac: descricao("opSimpNac", t(prest, "regTrib/opSimpNac"), LIMITES.opSimpNac),
    regApTribSN: descricao("regApTribSN", t(prest, "regTrib/regApTribSN"), LIMITES.regApTribSN),
  };
}

/**
 * Destinatário pelo indicador DPS/infDPS/IBSCBS/indDest (TSRTCIndDest): 0 = o próprio tomador/adquirente;
 * 1 = outra pessoa (bloco dest). Nunca deduzido pela ausência do bloco.
 */
function destinatario(dps: Element | null): { destinatario: DanfsePessoa | null; destinatarioModo: DestinatarioModo } {
  const indDest = t(dps, "IBSCBS/indDest");
  const dest = dps ? q(dps, "IBSCBS/dest") : null;
  if (indDest === "0") return { destinatario: null, destinatarioModo: "proprio_tomador" };
  if (dest) return { destinatario: pessoa(dest), destinatarioModo: "informado" };
  return { destinatario: null, destinatarioModo: "nao_identificado" };
}

export function mapParties(ctx: Ctx): PartiesSlice {
  const toma = ctx.dps ? q(ctx.dps, "toma") : null;
  const interm = ctx.dps ? q(ctx.dps, "interm") : null;
  return {
    prestador: prestador(ctx),
    tomador: toma ? pessoa(toma) : null,
    ...destinatario(ctx.dps),
    intermediario: interm ? pessoa(interm) : null,
  };
}
