import { DanfyError } from "../../errors.js";
import { decodeXml, loadXml } from "../../xml/load.js";
import { NFSE_NS, q, text } from "../../xml/query.js";
import { validateXsd } from "../../validation/xsd.js";
import { SIGNATARIO_SISTEMA_NACIONAL_NFSE, verifySignature, type SignerPolicy } from "../../validation/signature.js";
import type { TrustStore } from "../../validation/trust-store.js";

export type SituacaoEvento = "cancelada" | "substituida";

type Motivo = "MALFORMADO" | "XSD" | "ASSINATURA" | "CHAVE_DIVERGENTE" | "TIPO";

/**
 * Eventos que cancelam a nota (tiposEventos_v1.01.xsd, TSCodigoEventoNFSe; ver reference/xsd/README.md).
 * e101103 (solicitação de análise fiscal) e e105105 (cancelamento indeferido) não cancelam → TIPO.
 */
const TIPOS: Record<string, SituacaoEvento> = {
  e101101: "cancelada", // Cancelamento de NFS-e
  e105102: "substituida", // Cancelamento de NFS-e por Substituição
  e105104: "cancelada", // Cancelamento de NFS-e Deferido por Análise Fiscal
  e305101: "cancelada", // Cancelamento de NFS-e por Ofício
};

function invalido(motivo: Motivo, extra: Record<string, unknown> = {}, cause?: unknown): DanfyError {
  return new DanfyError("EVENTO_INVALIDO", { motivo, ...extra }, cause === undefined ? undefined : { cause });
}

function causaDe(e: DanfyError): string {
  const motivo = e.detalhes.motivo;
  return e.codigo === "XML_MALFORMADO" && typeof motivo === "string" ? motivo : e.codigo;
}

/**
 * Lê e valida um evento de NFS-e (cancelamento, inclusive deferido/por ofício, ou por substituição) e confirma que
 * se refere à nota `chaveNota`. Valida a assinatura do Sistema Nacional sobre `infEvento`; a assinatura
 * do autor (em `infPedReg`) não é validada na v1.
 */
export async function parseEvento(
  xml: string | Uint8Array,
  chaveNota: string,
  store: TrustStore,
  opts: { maxBytes: number; signer?: SignerPolicy },
): Promise<SituacaoEvento> {
  let doc: Document;
  try {
    doc = loadXml(xml, { maxBytes: opts.maxBytes });
  } catch (e) {
    // causa = código interno (ARQUIVO_GRANDE ou XML_MALFORMADO) e, se houver, o motivo (ENCODING, DTD, PARSE)
    if (e instanceof DanfyError) throw invalido("MALFORMADO", { causa: causaDe(e) }, e);
    throw e;
  }
  const root = doc.documentElement;
  if (!root || root.localName !== "evento" || root.namespaceURI !== NFSE_NS) throw invalido("MALFORMADO");

  try {
    await validateXsd(decodeXml(xml), "evento-1.01");
  } catch (e) {
    if (e instanceof DanfyError && e.codigo === "XSD_INVALIDO") throw invalido("XSD", {}, e);
    throw e;
  }

  const infEvento = q(root, "infEvento");
  if (!infEvento) throw invalido("MALFORMADO");
  try {
    verifySignature(doc, infEvento, store, {
      at: new Date(text(infEvento, "dhProc") ?? "invalido"),
      signer: opts.signer ?? SIGNATARIO_SISTEMA_NACIONAL_NFSE,
    });
  } catch (e) {
    if (e instanceof DanfyError && e.codigo === "ASSINATURA_INVALIDA") {
      const motivoAssinatura = e.detalhes.motivo;
      throw invalido("ASSINATURA", motivoAssinatura === undefined ? {} : { motivoAssinatura }, e);
    }
    throw e;
  }

  const infPedReg = q(infEvento, "pedRegEvento/infPedReg");
  if (!infPedReg || text(infPedReg, "chNFSe") !== chaveNota) throw invalido("CHAVE_DIVERGENTE");

  let situacao: SituacaoEvento | undefined;
  for (let n = infPedReg.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 1 && /^e\d{6}$/.test((n as Element).localName)) {
      situacao = TIPOS[(n as Element).localName];
      break;
    }
  }
  if (!situacao) throw invalido("TIPO");
  return situacao;
}
