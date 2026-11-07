// Informações Complementares (NT-008 v1.02, item 2.4.5 e Notas 7 a 10).

import { DASH, fmtMoney, fmtPct, toCents } from "../../format/money.js";
import { truncate } from "../../format/text.js";
import { q } from "../../xml/query.js";
import { type DanfseModel, LIMITES } from "./model.js";
import { type Ctx, first, t } from "./map-util.js";

export type InfoSlice = Pick<DanfseModel, "infoCompl" | "totaisAproximados">;

const LEI_TRANSPARENCIA = "Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012";

/** Ordem obrigatória da NT: prefixo + caminho (relativo a DPS/infDPS, salvo `nfse`). */
const ITENS: readonly { prefixo: string; dps?: string[]; nfse?: string }[] = [
  { prefixo: "Inf. Cont.:", dps: ["serv/infoCompl/xInfComp"] },
  { prefixo: "NFS-e Subst.:", dps: ["subst/chSubstda"] },
  { prefixo: "Doc. Ref.:", dps: ["serv/infoCompl/docRef"] },
  { prefixo: "Cod. Obra:", dps: ["serv/obra/cObra"] },
  // Leiaute 2026-02-09: IBSCBS/imovel/inscImobFisc; leiaute 2026-10-20: IBSCBS/imovel/gUnidImob/inscImobFisc.
  { prefixo: "Insc. Imob.:", dps: ["IBSCBS/imovel/inscImobFisc", "IBSCBS/imovel/gUnidImob/inscImobFisc"] },
  { prefixo: "Cod. Evt.:", dps: ["serv/atvEvento/idAtvEvt"] },
  { prefixo: "Doc. Tec.:", dps: ["serv/infoCompl/idDocTec"] },
  { prefixo: "Núm. Ped.:", dps: ["serv/infoCompl/xPed"] },
  { prefixo: "Item Ped.:", dps: ["serv/infoCompl/gItemPed/xItemPed"] },
  { prefixo: "Inf. A. T. Mun.:", nfse: "xOutInf" },
];

/**
 * Nota 10: valores monetários (vTotTrib) OU percentuais (pTotTrib). Optante do Simples Nacional (pTotTribSN): um
 * único percentual. indTotTrib (opção de não informar) ou sem totTrib: "-" nos três valores.
 */
function totaisAproximados(dps: Element | null): string {
  const tot = dps ? q(dps, "valores/trib/totTrib") : null;
  const v = tot ? q(tot, "vTotTrib") : null;
  const p = tot ? q(tot, "pTotTrib") : null;
  const sn = t(tot, "pTotTribSN");
  if (sn !== undefined) return `${LEI_TRANSPARENCIA}: Simples Nacional: ${fmtPct(sn)}`;
  const valor = (sufixo: "Fed" | "Est" | "Mun") =>
    v ? fmtMoney(toCents(t(v, `vTotTrib${sufixo}`))) : p ? fmtPct(t(p, `pTotTrib${sufixo}`)) : DASH;
  return `${LEI_TRANSPARENCIA}: Federais: ${valor("Fed")} ; Estaduais: ${valor("Est")} ; Municipais: ${valor("Mun")}`;
}

export function mapInfo({ nfse, dps }: Ctx): InfoSlice {
  const partes: string[] = [];
  for (const item of ITENS) {
    const v = item.nfse ? t(nfse, item.nfse) : first(dps, ...(item.dps ?? []));
    if (v !== undefined) partes.push(`${item.prefixo} ${v}`);
  }
  return {
    // Truncamento só da parte variável; a linha de Totais Aproximados é separada e fixa.
    infoCompl: partes.length ? truncate(partes.join(" | "), LIMITES.infoCompl) : DASH,
    totaisAproximados: totaisAproximados(dps),
  };
}
