import { DanfyError } from "../../errors.js";
import { loadXml } from "../../xml/load.js";
import { NFSE_NS, q, text } from "../../xml/query.js";
import { validateXsd } from "../../validation/xsd.js";
import { SIGNATARIO_SISTEMA_NACIONAL_NFSE, verifySignature, type SignerPolicy } from "../../validation/signature.js";
import type { TrustStore } from "../../validation/trust-store.js";

export type SituacaoEvento = "cancelada" | "substituida";

type Motivo = "MALFORMADO" | "XSD" | "ASSINATURA" | "CHAVE_DIVERGENTE" | "TIPO";

const TIPOS: Record<string, SituacaoEvento> = {
  e101101: "cancelada",
  e105102: "substituida",
};

function invalido(motivo: Motivo, extra: Record<string, unknown> = {}, cause?: unknown): DanfyError {
  return new DanfyError("EVENTO_INVALIDO", { motivo, ...extra }, cause === undefined ? undefined : { cause });
}

/**
 * Lê e valida um evento de NFS-e (cancelamento ou cancelamento por substituição) e confirma que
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
    if (e instanceof DanfyError) throw invalido("MALFORMADO", {}, e);
    throw e;
  }
  const root = doc.documentElement;
  if (!root || root.localName !== "evento" || root.namespaceURI !== NFSE_NS) throw invalido("MALFORMADO");

  try {
    await validateXsd(typeof xml === "string" ? xml : new TextDecoder("utf-8").decode(xml), "evento-1.01");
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
