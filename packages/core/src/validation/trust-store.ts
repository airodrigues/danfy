import { X509Certificate } from "node:crypto";
import { ICP_BRASIL_INTERMEDIATES, ICP_BRASIL_ROOTS } from "../reference/generated/icp-brasil.js";

export interface TrustStore {
  roots: X509Certificate[];
  intermediates: X509Certificate[];
}

let cache: TrustStore | undefined;

/**
 * Raízes e intermediárias ICP-Brasil embutidas no pacote (ver reference/icp-brasil/README.md), vindas do
 * módulo gerado `reference/generated/icp-brasil.ts` (sem leitura de disco; seguro para bundlers). Cacheado.
 */
export function loadIcpBrasilTrustStore(): TrustStore {
  cache ??= Object.freeze({
    roots: Object.freeze(ICP_BRASIL_ROOTS.map((p) => new X509Certificate(p))) as X509Certificate[],
    intermediates: Object.freeze(ICP_BRASIL_INTERMEDIATES.map((p) => new X509Certificate(p))) as X509Certificate[],
  });
  return cache;
}
