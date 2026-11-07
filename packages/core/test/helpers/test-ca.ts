import { X509Certificate } from "node:crypto";
import forge from "node-forge";
import { SignedXml } from "xml-crypto";
import type { TrustStore } from "../../src/validation/trust-store.js";

export interface Validade {
  notBefore: Date;
  notAfter: Date;
}

export interface TestCaOptions {
  /** Validade da raiz de teste (padrão: 2020-01-01 a 2040-01-01). */
  root?: Validade;
  /** Validade do certificado final (padrão: 2021-01-01 a 2039-01-01). */
  leaf?: Validade;
  /** Nome comum da raiz, para distinguir CAs diferentes. */
  rootCn?: string;
  /** Emite o certificado final com outro certificado (ex.: um certificado final, não-CA) em vez da raiz. */
  issuedBy?: { certPem: string; keyPem: string };
  /** Atalho: SAN do certificado final com otherName ICP-Brasil 2.16.76.1.3.3 (CNPJ) = este valor. */
  leafCnpj?: string;
  /** SAN do certificado final com estes otherNames (OID, valor e tipo ASN.1 do valor). */
  leafOtherNames?: OtherName[];
}

export interface OtherName {
  oid: string;
  value: string;
  /** Tipo universal ASN.1 do valor (padrão OCTET STRING, como nos certificados ICP-Brasil reais). */
  tipo?: "octet" | "utf8" | "printable" | "integer";
}

export const OID_ICP_CNPJ = "2.16.76.1.3.3";

export interface TestCa {
  store: TrustStore;
  rootPem: string;
  leafPem: string;
  leafKeyPem: string;
  /** Assina o elemento com `Id = refId`, colocando `<Signature>` como próximo irmão dele. */
  signXml(xml: string, refId: string, opts?: SignOptions): string;
}

export interface SignOptions {
  signatureAlgorithm?: string;
  digestAlgorithm?: string;
  canonicalizationAlgorithm?: string;
  transforms?: string[];
}

const PADRAO_ROOT: Validade = { notBefore: new Date("2020-01-01T00:00:00Z"), notAfter: new Date("2040-01-01T00:00:00Z") };
const PADRAO_LEAF: Validade = { notBefore: new Date("2021-01-01T00:00:00Z"), notAfter: new Date("2039-01-01T00:00:00Z") };

export const EXC_C14N_WC = "http://www.w3.org/2001/10/xml-exc-c14n#WithComments";
export const ENVELOPED = "http://www.w3.org/2000/09/xmldsig#enveloped-signature";
export const RSA_SHA256 = "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256";
export const SHA256 = "http://www.w3.org/2001/04/xmlenc#sha256";

let serial = 1;

function makeCert(
  subjectCn: string,
  publicKey: forge.pki.rsa.PublicKey,
  signer: { key: forge.pki.rsa.PrivateKey; subject: forge.pki.CertificateField[] } | undefined,
  selfKey: forge.pki.rsa.PrivateKey,
  validade: Validade,
  ca: boolean,
  otherNames: OtherName[] = [],
): forge.pki.Certificate {
  const cert = forge.pki.createCertificate();
  cert.publicKey = publicKey;
  cert.serialNumber = (serial++).toString(16).padStart(4, "0");
  cert.validity.notBefore = validade.notBefore;
  cert.validity.notAfter = validade.notAfter;
  const subject = [
    { name: "countryName", value: "BR" },
    { name: "organizationName", value: "Danfy Teste" },
    { name: "commonName", value: subjectCn },
  ];
  cert.setSubject(subject);
  cert.setIssuer(signer ? signer.subject : subject);
  const exts: object[] = [
    { name: "basicConstraints", cA: ca, critical: true },
    { name: "keyUsage", keyCertSign: ca, cRLSign: ca, digitalSignature: !ca, critical: true },
  ];
  if (otherNames.length > 0) exts.push({ id: "2.5.29.17", value: sanDer(otherNames) });
  cert.setExtensions(exts);
  cert.sign(signer ? signer.key : selfKey, forge.md.sha256.create());
  return cert;
}

/** GeneralNames DER (string binária forge) só com otherNames, no formato ICP-Brasil. */
function sanDer(names: OtherName[]): string {
  const { asn1 } = forge;
  const tipos = { octet: asn1.Type.OCTETSTRING, utf8: asn1.Type.UTF8, printable: asn1.Type.PRINTABLESTRING, integer: asn1.Type.INTEGER };
  const gn = asn1.create(
    asn1.Class.UNIVERSAL,
    asn1.Type.SEQUENCE,
    true,
    names.map((n) =>
      asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0, true, [
        asn1.create(asn1.Class.UNIVERSAL, asn1.Type.OID, false, asn1.oidToDer(n.oid).getBytes()),
        asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0, true, [
          asn1.create(asn1.Class.UNIVERSAL, tipos[n.tipo ?? "octet"], false, n.value),
        ]),
      ]),
    ),
  );
  return asn1.toDer(gn).getBytes();
}

/** CA de teste (raiz + certificado final) para assinar XML sinteticamente. */
export function createTestCa(opts: TestCaOptions = {}): TestCa {
  const rootKeys = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
  const leafKeys = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
  const root = makeCert(opts.rootCn ?? "Danfy Raiz de Teste", rootKeys.publicKey, undefined, rootKeys.privateKey, opts.root ?? PADRAO_ROOT, true);
  const emissor = opts.issuedBy
    ? {
        key: forge.pki.privateKeyFromPem(opts.issuedBy.keyPem),
        subject: forge.pki.certificateFromPem(opts.issuedBy.certPem).subject.attributes,
      }
    : { key: rootKeys.privateKey, subject: root.subject.attributes };
  const leaf = makeCert(
    "Danfy Assinador de Teste",
    leafKeys.publicKey,
    emissor,
    leafKeys.privateKey,
    opts.leaf ?? PADRAO_LEAF,
    false,
    [...(opts.leafOtherNames ?? []), ...(opts.leafCnpj ? [{ oid: OID_ICP_CNPJ, value: opts.leafCnpj }] : [])],
  );
  const rootPem = forge.pki.certificateToPem(root);
  const leafPem = forge.pki.certificateToPem(leaf);
  const leafKeyPem = forge.pki.privateKeyToPem(leafKeys.privateKey);

  return {
    store: { roots: [new X509Certificate(rootPem)], intermediates: [] },
    rootPem,
    leafPem,
    leafKeyPem,
    signXml(xml, refId, so = {}) {
      const sig = new SignedXml({
        privateKey: leafKeyPem,
        publicCert: leafPem,
        signatureAlgorithm: so.signatureAlgorithm ?? RSA_SHA256,
        canonicalizationAlgorithm: so.canonicalizationAlgorithm ?? EXC_C14N_WC,
      });
      sig.addReference({
        xpath: `//*[@Id='${refId}']`,
        uri: `#${refId}`,
        digestAlgorithm: so.digestAlgorithm ?? SHA256,
        transforms: so.transforms ?? [ENVELOPED, EXC_C14N_WC],
      });
      sig.computeSignature(xml, { location: { reference: `//*[@Id='${refId}']`, action: "after" } });
      return sig.getSignedXml();
    },
  };
}
