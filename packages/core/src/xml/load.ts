import { DOMParser } from "@xmldom/xmldom";
import { DanfyError } from "../errors.js";

const DTD_RE = /<!\s*(DOCTYPE|ENTITY)/i;
const DECL_RE = /^<\?xml\s[^>]*?\?>/;
const ENCODING_RE = /\bencoding\s*=\s*(?:"([^"]*)"|'([^']*)')/i;

/** Decodifica a entrada como UTF-8 (estrito) e remove BOM/espaços iniciais. Única fonte de decodificação. */
export function decodeXml(xml: string | Uint8Array): string {
  let str: string;
  if (typeof xml === "string") {
    str = xml;
  } else {
    try {
      str = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(xml);
    } catch (cause) {
      throw new DanfyError("XML_MALFORMADO", { motivo: "ENCODING" }, { cause });
    }
  }
  return str.replace(/^\s+/, ""); // \s inclui U+FEFF (BOM)
}

/**
 * Carrega o XML com segurança. Nunca inclui trechos do XML em mensagens/detalhes.
 * O tamanho é verificado em bytes antes de qualquer outra coisa.
 */
export function loadXml(xml: string | Uint8Array, opts: { maxBytes: number }): Document {
  const bytes = typeof xml === "string" ? Buffer.byteLength(xml, "utf8") : xml.byteLength;
  if (bytes > opts.maxBytes) {
    throw new DanfyError("ARQUIVO_GRANDE", { bytes, maxBytes: opts.maxBytes });
  }

  const str = decodeXml(xml);

  if (DTD_RE.test(str)) {
    throw new DanfyError("XML_MALFORMADO", { motivo: "DTD" });
  }

  const decl = DECL_RE.exec(str);
  if (decl) {
    const m = ENCODING_RE.exec(decl[0]);
    const enc = m ? (m[1] ?? m[2] ?? "") : undefined;
    if (enc !== undefined && enc.toLowerCase() !== "utf-8") {
      throw new DanfyError("XML_MALFORMADO", { motivo: "ENCODING" });
    }
  }

  const fail = (): never => {
    throw new DanfyError("XML_MALFORMADO", { motivo: "PARSE" });
  };
  let doc: Document;
  try {
    doc = new DOMParser({ onError: fail }).parseFromString(str, "text/xml") as unknown as Document;
  } catch (cause) {
    if (cause instanceof DanfyError) throw cause;
    throw new DanfyError("XML_MALFORMADO", { motivo: "PARSE" }, { cause });
  }
  if (!doc?.documentElement) {
    throw new DanfyError("XML_MALFORMADO", { motivo: "PARSE" });
  }
  return doc;
}
