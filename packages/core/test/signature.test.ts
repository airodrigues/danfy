import { describe, expect, it, vi } from "vitest";
import { X509Certificate } from "node:crypto";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { DanfyError } from "../src/errors.js";
import { loadXml } from "../src/xml/load.js";
import { NFSE_NS, q, text } from "../src/xml/query.js";
import { detectDocument } from "../src/detect.js";
import { loadIcpBrasilTrustStore, type TrustStore } from "../src/validation/trust-store.js";
import { SIGNATARIO_SISTEMA_NACIONAL_NFSE, verifySignature, type SignerPolicy } from "../src/validation/signature.js";
import { hasPrivateFixtures, listPrivateNfse } from "./helpers/fixtures.js";
import { createTestCa, OID_ICP_CNPJ } from "./helpers/test-ca.js";

const DSIG = "http://www.w3.org/2000/09/xmldsig#";
const CH = "3".repeat(50);
const ID = `NFS${CH}`;
const AT = new Date("2026-11-05T10:00:00-03:00");
const MAX = 1_048_576;

const sintetico = (extra = "") =>
  `<NFSe xmlns="${NFSE_NS}" versao="1.01"><infNFSe Id="${ID}"><xLocEmi>SEGREDO-VALOR</xLocEmi>` +
  `<valores><vLiq>100.00</vLiq></valores>${extra}<DPS versao="1.01"><infDPS Id="DPS${"4".repeat(42)}"><tpAmb>2</tpAmb></infDPS></DPS></infNFSe></NFSe>`;

const CNPJ_TESTE = "11222333000181";
const POL_TESTE: SignerPolicy = { nome: "Teste", cnpjs: [CNPJ_TESTE] };
const NACIONAL = SIGNATARIO_SISTEMA_NACIONAL_NFSE;
// SAN no formato ICP-Brasil: outros otherNames (CPF/nome do responsável etc.) antes do CNPJ.
const ca = createTestCa({ leafOtherNames: [{ oid: "2.16.76.1.3.4", value: "0".repeat(45) }], leafCnpj: CNPJ_TESTE });
const assinado = ca.signXml(sintetico(), ID);

function motivoDe(fn: () => void): string {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(DanfyError);
    const err = e as DanfyError;
    expect(err.codigo).toBe("ASSINATURA_INVALIDA");
    const det = JSON.stringify(err.detalhes);
    expect(det).not.toContain("SEGREDO-VALOR");
    expect(det).not.toContain(CH);
    expect(det).not.toContain("BEGIN CERTIFICATE");
    expect(Object.keys(err.detalhes).every((k) => k === "motivo" || k === "algoritmo")).toBe(true);
    return err.detalhes.motivo as string;
  }
  throw new Error("não lançou");
}

function verificar(
  xml: string,
  store: TrustStore,
  at = AT,
  alvo?: (doc: Document) => Element,
  signer: SignerPolicy = POL_TESTE,
): void {
  const doc = loadXml(xml, { maxBytes: MAX });
  const target = alvo ? alvo(doc) : detectDocument(doc).infNFSe;
  verifySignature(doc, target, store, { at, signer });
}

function elementos(doc: Document, ns: string, nome: string): Element[] {
  return Array.from(doc.getElementsByTagNameNS(ns, nome) as unknown as ArrayLike<Element>);
}

/** Aplica uma alteração no DOM e reserializa. */
function editar(xml: string, f: (doc: Document) => void): string {
  const doc = new DOMParser().parseFromString(xml, "text/xml") as unknown as Document;
  f(doc);
  return new XMLSerializer().serializeToString(doc as never);
}

describe("trust store ICP-Brasil", () => {
  it("carrega raízes e intermediárias, com cache", () => {
    const s = loadIcpBrasilTrustStore();
    expect(s.roots.length).toBeGreaterThanOrEqual(6);
    expect(s.intermediates.length).toBeGreaterThan(50);
    expect(s.roots.some((r) => r.subject.includes("Raiz Brasileira v5"))).toBe(true);
    expect(s.roots.some((r) => r.subject.includes("Raiz Brasileira v10"))).toBe(true);
    expect(loadIcpBrasilTrustStore()).toBe(s);
  });
});

describe.skipIf(!hasPrivateFixtures)("verifySignature com NFS-e reais", () => {
  const dhProc = (doc: Document, infNFSe: Element) => new Date(text(infNFSe, "dhProc") ?? "inválido");

  it("todas as NFS-e reais passam com o trust store ICP-Brasil", () => {
    const lista = listPrivateNfse();
    expect(lista.length).toBeGreaterThanOrEqual(2);
    const store = loadIcpBrasilTrustStore();
    lista.forEach((n, i) => {
      const doc = loadXml(n.xml, { maxBytes: MAX });
      const { infNFSe } = detectDocument(doc);
      expect(() => verifySignature(doc, infNFSe, store, { at: dhProc(doc, infNFSe), signer: NACIONAL }), `nota #${i + 1}`).not.toThrow();
    });
  });

  it("vLiq alterado → DIGEST", () => {
    const store = loadIcpBrasilTrustStore();
    for (const n of listPrivateNfse()) {
      const doc = loadXml(n.xml, { maxBytes: MAX });
      const { infNFSe } = detectDocument(doc);
      const vLiq = elementos(doc, NFSE_NS, "vLiq")[0];
      expect(vLiq).toBeDefined();
      vLiq!.textContent = "999999.99";
      expect(motivoDe(() => verifySignature(doc, infNFSe, store, { at: dhProc(doc, infNFSe), signer: NACIONAL }))).toBe("DIGEST");
    }
  });

  it("NFS-e real verificada com a CA de teste → CADEIA", () => {
    const n = listPrivateNfse()[0]!;
    const doc = loadXml(n.xml, { maxBytes: MAX });
    const { infNFSe } = detectDocument(doc);
    expect(motivoDe(() => verifySignature(doc, infNFSe, ca.store, { at: dhProc(doc, infNFSe), signer: NACIONAL }))).toBe("CADEIA");
  });

  it("NFS-e real com política de outro CNPJ → SIGNATARIO", () => {
    const n = listPrivateNfse()[0]!;
    const doc = loadXml(n.xml, { maxBytes: MAX });
    const { infNFSe } = detectDocument(doc);
    const store = loadIcpBrasilTrustStore();
    const outra: SignerPolicy = { nome: "Outro", cnpjs: [CNPJ_TESTE] };
    expect(motivoDe(() => verifySignature(doc, infNFSe, store, { at: dhProc(doc, infNFSe), signer: outra }))).toBe("SIGNATARIO");
  });

  it("NFS-e real fora da validade do certificado → VALIDADE", () => {
    const n = listPrivateNfse()[0]!;
    const doc = loadXml(n.xml, { maxBytes: MAX });
    const { infNFSe } = detectDocument(doc);
    const store = loadIcpBrasilTrustStore();
    expect(motivoDe(() => verifySignature(doc, infNFSe, store, { at: new Date("2050-01-01T00:00:00Z"), signer: NACIONAL }))).toBe("VALIDADE");
  });
});

describe("verifySignature sintético", () => {
  it("assinado e verificado pela CA de teste → passa", () => {
    expect(() => verificar(assinado, ca.store)).not.toThrow();
  });

  it("a Signature fica como irmã do infNFSe", () => {
    const doc = loadXml(assinado, { maxBytes: MAX });
    const sig = elementos(doc, DSIG, "Signature")[0]!;
    expect(sig.parentNode).toBe(doc.documentElement);
  });

  it("sem <Signature> → AUSENTE", () => {
    expect(motivoDe(() => verificar(sintetico(), ca.store))).toBe("AUSENTE");
  });

  it("Signature dentro de outro elemento (não irmã) → AUSENTE", () => {
    const xml = editar(assinado, (doc) => {
      const sig = elementos(doc, DSIG, "Signature")[0]!;
      const box = doc.createElementNS(NFSE_NS, "extra");
      doc.documentElement.replaceChild(box, sig);
      box.appendChild(sig);
    });
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("AUSENTE");
  });

  it("assinado pela CA de teste e verificado com o trust store ICP → CADEIA", () => {
    // A cadeia é conferida antes do signatário: mesmo com a política nacional, o motivo é CADEIA.
    expect(motivoDe(() => verificar(assinado, loadIcpBrasilTrustStore(), AT, undefined, NACIONAL))).toBe("CADEIA");
  });

  it("assinado por outra CA de teste → CADEIA", () => {
    const outra = createTestCa({ rootCn: "Outra Raiz" });
    expect(motivoDe(() => verificar(outra.signXml(sintetico(), ID), ca.store))).toBe("CADEIA");
  });

  it("certificado final (não-CA) usado como emissor → CADEIA", () => {
    const sub = createTestCa({ issuedBy: { certPem: ca.leafPem, keyPem: ca.leafKeyPem } });
    const store: TrustStore = { roots: ca.store.roots, intermediates: [new X509Certificate(ca.leafPem)] };
    expect(motivoDe(() => verificar(sub.signXml(sintetico(), ID), store))).toBe("CADEIA");
  });

  it("certificado final expirado antes de opts.at → VALIDADE", () => {
    const vencida = createTestCa({
      leaf: { notBefore: new Date("2020-01-01T00:00:00Z"), notAfter: new Date("2025-01-01T00:00:00Z") },
    });
    expect(motivoDe(() => verificar(vencida.signXml(sintetico(), ID), vencida.store))).toBe("VALIDADE");
  });

  it("raiz expirada antes de opts.at → VALIDADE", () => {
    const vencida = createTestCa({
      root: { notBefore: new Date("2010-01-01T00:00:00Z"), notAfter: new Date("2026-01-01T00:00:00Z") },
      leaf: { notBefore: new Date("2021-01-01T00:00:00Z"), notAfter: new Date("2030-01-01T00:00:00Z") },
    });
    expect(motivoDe(() => verificar(vencida.signXml(sintetico(), ID), vencida.store))).toBe("VALIDADE");
  });

  it("opts.at antes do início da validade → VALIDADE", () => {
    expect(motivoDe(() => verificar(assinado, ca.store, new Date("2020-06-01T00:00:00Z")))).toBe("VALIDADE");
  });

  it("opts.at inválido → VALIDADE", () => {
    expect(motivoDe(() => verificar(assinado, ca.store, new Date("x")))).toBe("VALIDADE");
  });

  it("conteúdo alterado → DIGEST", () => {
    const xml = assinado.replace("<vLiq>100.00</vLiq>", "<vLiq>900.00</vLiq>");
    expect(xml).not.toBe(assinado);
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("DIGEST");
  });

  it("SignatureValue alterado → ASSINATURA", () => {
    const xml = editar(assinado, (doc) => {
      const sv = elementos(doc, DSIG, "SignatureValue")[0]!;
      const b = Buffer.from(sv.textContent!.replace(/\s/g, ""), "base64");
      b[10] = b[10]! ^ 0xff;
      sv.textContent = b.toString("base64");
    });
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("ASSINATURA");
  });

  it("KeyInfo trocado por outro certificado da mesma CA não verifica → ASSINATURA", () => {
    const outra = createTestCa();
    const b64 = outra.leafPem.replace(/-----[^-]+-----|\s/g, "");
    const xml = editar(assinado, (doc) => {
      elementos(doc, DSIG, "X509Certificate")[0]!.textContent = b64;
    });
    expect(motivoDe(() => verificar(xml, outra.store))).toBe("ASSINATURA");
  });

  it("KeyInfo sem certificado → ASSINATURA", () => {
    const xml = editar(assinado, (doc) => {
      const ki = elementos(doc, DSIG, "KeyInfo")[0]!;
      ki.parentNode!.removeChild(ki);
    });
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("ASSINATURA");
  });

  it("certificado da raiz adicionado ao KeyInfo não muda nada (só o final conta)", () => {
    const outra = createTestCa();
    const xml = editar(outra.signXml(sintetico(), ID), (doc) => {
      const data = elementos(doc, DSIG, "X509Data")[0]!;
      const c = doc.createElementNS(DSIG, "X509Certificate");
      c.textContent = ca.rootPem.replace(/-----[^-]+-----|\s/g, "");
      data.appendChild(c);
    });
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("CADEIA");
  });

  it("wrapping: segundo infNFSe adulterado com o mesmo Id, target no adulterado → REFERENCIA", () => {
    const xml = editar(assinado, (doc) => {
      const orig = elementos(doc, NFSE_NS, "infNFSe")[0]!;
      const falso = orig.cloneNode(true) as Element;
      elementos(falso as unknown as Document, NFSE_NS, "vLiq")[0]!.textContent = "999999.99";
      const box = doc.createElementNS(NFSE_NS, "extra");
      box.appendChild(falso);
      doc.documentElement.appendChild(box);
    });
    const alvo = (doc: Document) =>
      elementos(doc, NFSE_NS, "infNFSe").find((e) => (e.parentNode as Element).localName === "extra")!;
    expect(motivoDe(() => verificar(xml, ca.store, AT, alvo))).toBe("REFERENCIA");
    // E com o target no original, a duplicata também é recusada.
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("REFERENCIA");
  });

  it("wrapping: adulterado como primeiro filho (detectDocument o escolheria) → REFERENCIA", () => {
    const xml = editar(assinado, (doc) => {
      const orig = elementos(doc, NFSE_NS, "infNFSe")[0]!;
      const falso = orig.cloneNode(true) as Element;
      elementos(falso as unknown as Document, NFSE_NS, "vLiq")[0]!.textContent = "999999.99";
      doc.documentElement.insertBefore(falso, orig);
    });
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("REFERENCIA");
  });

  it("divergência entre o documento verificado e o DOM do chamador → REFERENCIA", () => {
    // Simula um diferencial de parser: o xml-crypto recebe o XML assinado original, mas o
    // `target` do chamador (que seria mapeado para o PDF) tem outro conteúdo.
    const doc = loadXml(assinado, { maxBytes: MAX });
    const { infNFSe } = detectDocument(doc);
    elementos(doc, NFSE_NS, "vLiq")[0]!.textContent = "999999.99";
    const orig = XMLSerializer.prototype.serializeToString;
    const spy = vi.spyOn(XMLSerializer.prototype, "serializeToString").mockImplementation(function (this: XMLSerializer, n, ...r) {
      return (n as unknown) === doc ? assinado : orig.call(this, n, ...r);
    });
    try {
      expect(motivoDe(() => verifySignature(doc, infNFSe, ca.store, { at: AT, signer: POL_TESTE }))).toBe("REFERENCIA");
    } finally {
      spy.mockRestore();
    }
  });

  it("Id duplicado em outro elemento qualquer (id minúsculo, outro namespace) → REFERENCIA", () => {
    const xml = editar(assinado, (doc) => {
      const e = doc.createElementNS("urn:x", "x:outro");
      e.setAttributeNS("urn:y", "y:id", ID);
      doc.documentElement.appendChild(e);
    });
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("REFERENCIA");
  });

  it("target sem Id → REFERENCIA", () => {
    const xml = editar(assinado, (doc) => elementos(doc, NFSE_NS, "infNFSe")[0]!.removeAttribute("Id"));
    expect(motivoDe(() => verificar(xml, ca.store, AT, (d) => elementos(d, NFSE_NS, "infNFSe")[0]!))).toBe("REFERENCIA");
  });

  it("Reference URI apontando para outro elemento → REFERENCIA", () => {
    const outro = ca.signXml(sintetico(), `DPS${"4".repeat(42)}`);
    const xml = editar(outro, (doc) => {
      // move a Signature (irmã da DPS) para ser irmã do infNFSe
      const sig = elementos(doc, DSIG, "Signature")[0]!;
      sig.parentNode!.removeChild(sig);
      doc.documentElement.appendChild(sig);
    });
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("REFERENCIA");
  });

  it("duas Signature irmãs → REFERENCIA", () => {
    const xml = editar(assinado, (doc) => {
      const sig = elementos(doc, DSIG, "Signature")[0]!;
      doc.documentElement.appendChild(sig.cloneNode(true));
    });
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("REFERENCIA");
  });

  it("duas Reference no SignedInfo → REFERENCIA", () => {
    const xml = editar(assinado, (doc) => {
      const ref = elementos(doc, DSIG, "Reference")[0]!;
      ref.parentNode!.appendChild(ref.cloneNode(true));
    });
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("REFERENCIA");
  });

  it("comentário injetado no conteúdo assinado → REFERENCIA", () => {
    const xml = assinado.replace("<vLiq>100.00</vLiq>", "<vLiq>1<!--x-->00.00</vLiq>");
    expect(xml).not.toBe(assinado);
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("REFERENCIA");
  });

  it.each([
    ["SignatureMethod rsa-sha512", { signatureAlgorithm: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha512" }],
    ["DigestMethod sha512", { digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha512" }],
    ["c14n#WithComments", { canonicalizationAlgorithm: "http://www.w3.org/TR/2001/REC-xml-c14n-20010315#WithComments" }],
  ])("algoritmo fora da lista (%s) → ASSINATURA", (_nome, so) => {
    const xml = ca.signXml(sintetico(), ID, so);
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("ASSINATURA");
  });

  it("SignatureMethod hmac-sha1 → ASSINATURA", () => {
    const xml = assinado.replace(
      "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256",
      "http://www.w3.org/2000/09/xmldsig#hmac-sha1",
    );
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("ASSINATURA");
  });

  it("transform XPath → ASSINATURA", () => {
    const xml = assinado.replace(
      '<Transform Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#WithComments"',
      '<Transform Algorithm="http://www.w3.org/TR/1999/REC-xpath-19991116"',
    );
    expect(xml).not.toBe(assinado);
    expect(motivoDe(() => verificar(xml, ca.store))).toBe("ASSINATURA");
  });

  it.each([
    ["rsa-sha1 + sha1 + exc-c14n", {
      signatureAlgorithm: "http://www.w3.org/2000/09/xmldsig#rsa-sha1",
      digestAlgorithm: "http://www.w3.org/2000/09/xmldsig#sha1",
      canonicalizationAlgorithm: "http://www.w3.org/2001/10/xml-exc-c14n#",
      transforms: ["http://www.w3.org/2000/09/xmldsig#enveloped-signature", "http://www.w3.org/2001/10/xml-exc-c14n#"],
    }],
    ["c14n", {
      canonicalizationAlgorithm: "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
      transforms: ["http://www.w3.org/2000/09/xmldsig#enveloped-signature", "http://www.w3.org/TR/2001/REC-xml-c14n-20010315"],
    }],
  ])("algoritmos aceitos (%s) → passa", (_nome, so) => {
    expect(() => verificar(ca.signXml(sintetico(), ID, so), ca.store)).not.toThrow();
  });

  it("target que não é o infNFSe da NFSe (ex.: infDPS sem Signature irmã) → AUSENTE", () => {
    expect(motivoDe(() => verificar(assinado, ca.store, AT, (d) => q(q(d.documentElement, "infNFSe")!, "DPS/infDPS")!))).toBe("AUSENTE");
  });

  it("certificado com SAN ICP de outro CNPJ, cadeia válida → SIGNATARIO", () => {
    expect(motivoDe(() => verificar(assinado, ca.store, AT, undefined, NACIONAL))).toBe("SIGNATARIO");
  });

  it("o mesmo certificado com o CNPJ dele na política → passa", () => {
    expect(() => verificar(assinado, ca.store, AT, undefined, { nome: "X", cnpjs: ["00000000000191", CNPJ_TESTE] })).not.toThrow();
  });

  it("política vazia → SIGNATARIO", () => {
    expect(motivoDe(() => verificar(assinado, ca.store, AT, undefined, { nome: "Vazia", cnpjs: [] }))).toBe("SIGNATARIO");
  });

  describe("SAN do certificado final", () => {
    const signer = { nome: "T", cnpjs: [CNPJ_TESTE, "1122233300018"] };
    const caso = (opts: Parameters<typeof createTestCa>[0]) => {
      const c = createTestCa(opts);
      return () => verificar(c.signXml(sintetico(), ID), c.store, AT, undefined, signer);
    };
    it("sem SAN → SIGNATARIO", () => {
      expect(motivoDe(caso({}))).toBe("SIGNATARIO");
    });
    it("SAN só com outros otherNames ICP (o CNPJ como CPF 2.16.76.1.3.1) → SIGNATARIO", () => {
      expect(motivoDe(caso({ leafOtherNames: [{ oid: "2.16.76.1.3.1", value: CNPJ_TESTE }] }))).toBe("SIGNATARIO");
    });
    it("dois CNPJs no SAN → SIGNATARIO", () => {
      expect(motivoDe(caso({ leafOtherNames: [{ oid: OID_ICP_CNPJ, value: "00000000000191" }], leafCnpj: CNPJ_TESTE }))).toBe("SIGNATARIO");
    });
    it("CNPJ sem 14 dígitos, mesmo listado na política → SIGNATARIO", () => {
      expect(motivoDe(caso({ leafCnpj: "1122233300018" }))).toBe("SIGNATARIO");
    });
    it("valor do CNPJ com tipo ASN.1 inesperado (INTEGER) → SIGNATARIO", () => {
      expect(motivoDe(caso({ leafOtherNames: [{ oid: OID_ICP_CNPJ, value: CNPJ_TESTE, tipo: "integer" }] }))).toBe("SIGNATARIO");
    });
    it("CNPJ em UTF8String → passa", () => {
      expect(caso({ leafOtherNames: [{ oid: OID_ICP_CNPJ, value: CNPJ_TESTE, tipo: "utf8" }] })).not.toThrow();
    });
  });
});
