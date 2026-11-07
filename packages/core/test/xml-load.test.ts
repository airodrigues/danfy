import { describe, expect, it } from "vitest";
import { DanfyError } from "../src/errors.js";
import { loadXml } from "../src/xml/load.js";
import { NFSE_NS, q, text } from "../src/xml/query.js";

const opts = { maxBytes: 1_048_576 };
const fail = (fn: () => unknown): DanfyError => {
  try { fn(); } catch (e) { return e as DanfyError; }
  throw new Error("não lançou");
};

describe("loadXml", () => {
  it("rejeita > maxBytes", () => {
    const xml = "<a>" + "x".repeat(1_048_577 - 7) + "</a>";
    expect(Buffer.byteLength(xml)).toBe(1_048_577);
    expect(fail(() => loadXml(xml, opts)).codigo).toBe("ARQUIVO_GRANDE");
  });
  it("conta bytes UTF-8, não caracteres", () => {
    const xml = "<a>" + "é".repeat(600_000) + "</a>";
    expect(fail(() => loadXml(xml, opts)).codigo).toBe("ARQUIVO_GRANDE");
  });
  it("XML malformado", () => {
    const e = fail(() => loadXml("<a>", opts));
    expect(e.codigo).toBe("XML_MALFORMADO");
  });
  it("rejeita DOCTYPE e ENTITY", () => {
    for (const x of ['<!DOCTYPE a [<!ENTITY e "x">]><a>&e;</a>', "<!DOCTYPE a><a/>", "<a><!ENTITY e 'x'></a>"]) {
      const e = fail(() => loadXml(x, opts));
      expect(e.codigo).toBe("XML_MALFORMADO");
      expect(e.detalhes.motivo).toBe("DTD");
    }
  });
  it("aceita BOM e espaços antes de <?xml", () => {
    const doc = loadXml('\uFEFF  \n<?xml version="1.0" encoding="UTF-8"?><a><b>1</b></a>', opts);
    expect(doc.documentElement?.nodeName).toBe("a");
  });
  it("rejeita encoding ISO-8859-1", () => {
    const e = fail(() => loadXml('<?xml version="1.0" encoding="ISO-8859-1"?><a/>', opts));
    expect(e.codigo).toBe("XML_MALFORMADO");
    expect(e.detalhes.motivo).toBe("ENCODING");
  });
  it("aceita Uint8Array UTF-8 e com BOM", () => {
    const enc = new TextEncoder();
    expect(loadXml(enc.encode("<a>é</a>"), opts).documentElement?.textContent).toBe("é");
    const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...enc.encode("<a/>")]);
    expect(loadXml(bom, opts).documentElement?.nodeName).toBe("a");
  });
  it("Uint8Array inválido → ENCODING", () => {
    const e = fail(() => loadXml(new Uint8Array([0x3c, 0x61, 0x3e, 0xff, 0x3c, 0x2f, 0x61, 0x3e]), opts));
    expect(e.codigo).toBe("XML_MALFORMADO");
    expect(e.detalhes.motivo).toBe("ENCODING");
  });
  it("Uint8Array grande → ARQUIVO_GRANDE", () => {
    expect(fail(() => loadXml(new Uint8Array(1_048_577), opts)).codigo).toBe("ARQUIVO_GRANDE");
  });
  it("não vaza XML na mensagem", () => {
    const e = fail(() => loadXml("<segredo123>", opts));
    expect(e.message).not.toContain("segredo123");
    expect(JSON.stringify(e.detalhes)).not.toContain("segredo123");
  });
});

describe("query", () => {
  const doc = loadXml(
    `<NFSe xmlns="${NFSE_NS}"><infNFSe><prest><CNPJ> 123 </CNPJ><vazio> </vazio></prest></infNFSe></NFSe>`,
    opts,
  );
  it("text encontra no namespace NFS-e (trim)", () => {
    expect(text(doc, "NFSe/infNFSe/prest/CNPJ")).toBe("123");
    expect(text(doc.documentElement!, "infNFSe/prest/CNPJ")).toBe("123");
  });
  it("vazio/ausente → undefined", () => {
    expect(text(doc, "NFSe/infNFSe/prest/vazio")).toBeUndefined();
    expect(text(doc, "NFSe/x")).toBeUndefined();
  });
  it("q devolve null para inexistente", () => {
    expect(q(doc, "NFSe/nada")).toBeNull();
    expect(q(doc, "NFSe/infNFSe")?.localName).toBe("infNFSe");
  });
  it("ignora elementos em outro namespace", () => {
    const d = loadXml('<a xmlns="urn:x"><b>1</b></a>', opts);
    expect(q(d, "a/b")).toBeNull();
  });
});
