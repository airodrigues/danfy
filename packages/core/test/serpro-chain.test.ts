import { X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DanfyError } from "../src/errors.js";
import { cnpjsDoCertificado } from "../src/validation/icp-san.js";
import { SIGNATARIO_SISTEMA_NACIONAL_NFSE, verificarCertificadoSignatario } from "../src/validation/signature.js";
import { loadIcpBrasilTrustStore } from "../src/validation/trust-store.js";

// Certificado PÚBLICO do Sistema Nacional NFS-e (SERPRO) que assina toda NFS-e de produção: extraído do KeyInfo da
// Signature externa de uma NFS-e real; não contém dados de contribuintes (só SERPRO/sistema nacional).
// Roda sempre (sem fixtures-private): prova em CI que o trust store embutido encadeia um certificado real.
const SERPRO = new X509Certificate(readFileSync(new URL("./fixtures/public/serpro-sistema-nacional.pem", import.meta.url)));
const DENTRO = new Date("2026-11-01T12:00:00Z"); // validade do certificado: 2026-09-25 a 2027-09-25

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

describe("certificado real do Sistema Nacional (SERPRO) × trust store ICP-Brasil embutido", () => {
  const store = loadIcpBrasilTrustStore();

  it("é o certificado final do SERPRO (sem dados de contribuinte)", () => {
    expect(SERPRO.ca).toBe(false);
    expect(SERPRO.subject).toMatch(/NFSE\.GOV\.BR/);
    expect(SERPRO.issuer).toMatch(/CN=Autoridade Certificadora do SERPRO Final SSL/);
    expect(cnpjsDoCertificado(SERPRO)).toEqual(["33683111000107"]);
  });

  it("encadeia até uma raiz ICP-Brasil e satisfaz SIGNATARIO_SISTEMA_NACIONAL_NFSE numa data da validade", () => {
    expect(() =>
      verificarCertificadoSignatario(SERPRO, store, { at: DENTRO, signer: SIGNATARIO_SISTEMA_NACIONAL_NFSE }),
    ).not.toThrow();
  });

  it("fora da validade -> VALIDADE; store vazio -> CADEIA; outra política -> SIGNATARIO", () => {
    const signer = SIGNATARIO_SISTEMA_NACIONAL_NFSE;
    expect(motivo(() => verificarCertificadoSignatario(SERPRO, store, { at: new Date("2026-01-01T00:00:00Z"), signer }))).toBe("VALIDADE");
    expect(motivo(() => verificarCertificadoSignatario(SERPRO, { roots: [], intermediates: [] }, { at: DENTRO, signer }))).toBe("CADEIA");
    expect(motivo(() => verificarCertificadoSignatario(SERPRO, { roots: store.roots, intermediates: [] }, { at: DENTRO, signer }))).toBe("CADEIA");
    expect(
      motivo(() => verificarCertificadoSignatario(SERPRO, store, { at: DENTRO, signer: { nome: "Outro", cnpjs: ["11222333000181"] } })),
    ).toBe("SIGNATARIO");
  });
});
