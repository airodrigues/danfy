import { X509Certificate } from "node:crypto";
import { describe, expect, it } from "vitest";
import { DanfyError } from "../src/errors.js";
import { cnpjsDoCertificado } from "../src/validation/icp-san.js";
import { SIGNATARIO_SISTEMA_NACIONAL_NFSE, verificarCertificadoSignatario } from "../src/validation/signature.js";
import { loadIcpBrasilTrustStore } from "../src/validation/trust-store.js";
import { hasPrivateFixtures, listPrivateNfse } from "./helpers/fixtures.js";

// Nenhum certificado final (leaf) é versionado: o do SERPRO traz dados pessoais de quem o solicitou. Em CI, a prova
// usa só certificados de AC (públicos, sem dados pessoais) embutidos no trust store; a prova com o leaf real roda
// apenas com fixtures-private/, extraindo-o em memória do KeyInfo da assinatura externa (nunca gravado em disco).

const SERPRO_FINAL_SSL = "Autoridade Certificadora do SERPRO Final SSL";
const SERPRO_V4 = "Autoridade Certificadora SERPRO v4";
const RAIZ_V5 = "Autoridade Certificadora Raiz Brasileira v5";
const DENTRO_ACS = new Date("2026-11-01T12:00:00Z"); // as três ACs valem até fev/mar de 2029

function cn(nome: string): (c: X509Certificate) => boolean {
  return (c) => c.subject.split("\n").includes(`CN=${nome}`);
}

function valido(c: X509Certificate, at: Date): boolean {
  return Date.parse(c.validFrom) <= at.getTime() && at.getTime() <= Date.parse(c.validTo);
}

function motivo(fn: () => void): unknown {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(DanfyError);
    expect((e as DanfyError).codigo).toBe("ASSINATURA_INVALIDA");
    return (e as DanfyError).detalhes.motivo;
  }
  throw new Error("esperava falha");
}

describe("trust store ICP-Brasil embutido contém a cadeia emissora do Sistema Nacional (SERPRO)", () => {
  const store = loadIcpBrasilTrustStore();

  it("AC SERPRO Final SSL → AC SERPRO v4 → Raiz Brasileira v5 (checkIssued + verify, numa data fixa da validade)", () => {
    const finalSsl = store.intermediates.filter(cn(SERPRO_FINAL_SSL));
    const v4 = store.intermediates.filter(cn(SERPRO_V4));
    const raiz = store.roots.filter(cn(RAIZ_V5));
    expect(finalSsl).toHaveLength(1);
    expect(v4).toHaveLength(1);
    expect(raiz).toHaveLength(1);

    const [a, b, r] = [finalSsl[0]!, v4[0]!, raiz[0]!];
    for (const c of [a, b, r]) {
      expect(c.ca).toBe(true);
      expect(valido(c, DENTRO_ACS)).toBe(true);
    }
    expect(a.checkIssued(b)).toBe(true);
    expect(a.verify(b.publicKey)).toBe(true);
    expect(b.checkIssued(r)).toBe(true);
    expect(b.verify(r.publicKey)).toBe(true);
    expect(r.checkIssued(r)).toBe(true);
    expect(r.verify(r.publicKey)).toBe(true);
    // Controle negativo: a Final SSL não é emitida diretamente pela raiz.
    expect(a.verify(r.publicKey)).toBe(false);
  });
});

/** Certificado final da assinatura externa (irmã de infNFSe), extraído em memória do XML. */
function leafExterno(xml: string): X509Certificate | undefined {
  const fim = xml.indexOf("</infNFSe>");
  if (fim < 0) return undefined;
  const m = /<(?:[\w-]+:)?X509Certificate>([\s\S]*?)<\/(?:[\w-]+:)?X509Certificate>/.exec(xml.slice(fim));
  if (!m) return undefined;
  return new X509Certificate(Buffer.from(m[1]!.replace(/\s+/g, ""), "base64"));
}

describe.skipIf(!hasPrivateFixtures)("certificado final real do Sistema Nacional (fixtures privadas) × trust store", () => {
  const store = loadIcpBrasilTrustStore();
  const leaves = hasPrivateFixtures
    ? listPrivateNfse()
        .map((n) => leafExterno(n.xml))
        .filter((c): c is X509Certificate => c !== undefined && c.issuer.split("\n").includes(`CN=${SERPRO_FINAL_SSL}`))
    : [];

  it("há pelo menos uma nota assinada pelo SERPRO Final SSL", () => {
    expect(leaves.length).toBeGreaterThan(0);
  });

  it("encadeia até a raiz e satisfaz SIGNATARIO_SISTEMA_NACIONAL_NFSE numa data da validade", () => {
    for (const leaf of leaves) {
      expect(leaf.ca).toBe(false);
      expect(cnpjsDoCertificado(leaf)).toEqual(["33683111000107"]);
      const meio = new Date((Date.parse(leaf.validFrom) + Date.parse(leaf.validTo)) / 2);
      expect(() =>
        verificarCertificadoSignatario(leaf, store, { at: meio, signer: SIGNATARIO_SISTEMA_NACIONAL_NFSE }),
      ).not.toThrow();
    }
  });

  it("fora da validade -> VALIDADE; store vazio -> CADEIA; outra política -> SIGNATARIO", () => {
    const signer = SIGNATARIO_SISTEMA_NACIONAL_NFSE;
    for (const leaf of leaves) {
      const meio = new Date((Date.parse(leaf.validFrom) + Date.parse(leaf.validTo)) / 2);
      const antes = new Date(Date.parse(leaf.validFrom) - 86_400_000);
      expect(motivo(() => verificarCertificadoSignatario(leaf, store, { at: antes, signer }))).toBe("VALIDADE");
      expect(motivo(() => verificarCertificadoSignatario(leaf, { roots: [], intermediates: [] }, { at: meio, signer }))).toBe("CADEIA");
      expect(
        motivo(() => verificarCertificadoSignatario(leaf, { roots: store.roots, intermediates: [] }, { at: meio, signer })),
      ).toBe("CADEIA");
      expect(
        motivo(() => verificarCertificadoSignatario(leaf, store, { at: meio, signer: { nome: "Outro", cnpjs: ["11222333000181"] } })),
      ).toBe("SIGNATARIO");
    }
  });
});
