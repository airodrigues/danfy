import { DanfyError } from "./errors.js";
import { NFSE_NS, q } from "./xml/query.js";

const NFE_NS = "http://www.portalfiscal.inf.br/nfe";

export interface DetectedDocument {
  tipo: "nfse";
  infNFSe: Element;
  chave: string;
}

/** Identifica o documento: só NFS-e é suportada; DPS e NF-e modelo 55 são rejeitadas com motivo. */
export function detectDocument(doc: Document): DetectedDocument {
  const root = doc.documentElement;
  const nome = root.localName;
  const ns = root.namespaceURI;

  if (ns === NFSE_NS && nome === "NFSe") {
    const infNFSe = q(root, "infNFSe");
    const m = infNFSe ? /^NFS(\d{50})$/.exec(infNFSe.getAttribute("Id") ?? "") : null;
    if (!infNFSe || !m) throw new DanfyError("XSD_INVALIDO", { campo: "infNFSe/@Id" });
    return { tipo: "nfse", infNFSe, chave: m[1]! };
  }
  if (ns === NFSE_NS && nome === "DPS") throw new DanfyError("TIPO_NAO_SUPORTADO", { motivo: "DPS" });
  if (ns === NFE_NS && (nome === "nfeProc" || nome === "NFe")) {
    throw new DanfyError("TIPO_NAO_SUPORTADO", { motivo: "NFE55" });
  }
  throw new DanfyError("TIPO_NAO_SUPORTADO", { motivo: "DESCONHECIDO" });
}
