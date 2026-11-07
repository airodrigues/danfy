// Monta o modelo de exibição do DANFSe a partir de uma infNFSe já validada (NT-008 v1.02).

import { toCents } from "../../format/money.js";
import { q } from "../../xml/query.js";
import { chaveDe, mapHeader } from "./map-header.js";
import { mapInfo } from "./map-info.js";
import { mapParties } from "./map-parties.js";
import { mapTaxes } from "./map-taxes.js";
import { type Ctx, ctxOf, t } from "./map-util.js";
import type { DanfseModel, DocumentoMetadados } from "./model.js";

const docBruto = (el: Element | null) => (el ? (t(el, "CNPJ") ?? t(el, "CPF") ?? t(el, "NIF")) : undefined);

function metadados({ nfse, dps }: Ctx): DocumentoMetadados {
  const prest = dps ? q(dps, "prest") : null;
  const emit = q(nfse, "emit");
  const toma = dps ? q(dps, "toma") : null;
  const prestadorDoc = docBruto(prest) ?? docBruto(emit) ?? "";
  const mesmoEmit = docBruto(emit) === prestadorDoc;
  const md: DocumentoMetadados = {
    chave: chaveDe(nfse),
    numero: t(nfse, "nNFSe") ?? "",
    competencia: t(dps, "dCompet") ?? "",
    prestadorDoc,
    prestadorNome: t(prest, "xNome") ?? (mesmoEmit ? t(emit, "xNome") : undefined) ?? "",
    tpAmb: t(dps, "tpAmb") === "2" ? 2 : 1,
  };
  const tomadorDoc = docBruto(toma);
  const tomadorNome = t(toma, "xNome");
  const vLiq = toCents(t(nfse, "valores/vLiq"));
  if (tomadorDoc !== undefined) md.tomadorDoc = tomadorDoc;
  if (tomadorNome !== undefined) md.tomadorNome = tomadorNome;
  if (vLiq !== undefined) md.valorLiquidoCentavos = vLiq;
  return md;
}

export function mapDanfse(infNFSe: Element): DanfseModel {
  const ctx = ctxOf(infNFSe);
  return {
    ...mapHeader(ctx),
    ...mapParties(ctx),
    ...mapTaxes(ctx),
    ...mapInfo(ctx),
    metadados: metadados(ctx),
  };
}
