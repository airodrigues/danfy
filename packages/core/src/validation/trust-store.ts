import { X509Certificate } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export interface TrustStore {
  roots: X509Certificate[];
  intermediates: X509Certificate[];
}

const BASE = new URL("../reference/icp-brasil/", import.meta.url);
const PEM_RE = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;

function carregarDir(sub: string): X509Certificate[] {
  const dir = fileURLToPath(new URL(sub, BASE));
  const certs: X509Certificate[] = [];
  for (const f of readdirSync(dir).filter((n) => n.toLowerCase().endsWith(".pem")).sort()) {
    for (const pem of readFileSync(`${dir}/${f}`, "ascii").match(PEM_RE) ?? []) {
      certs.push(new X509Certificate(pem));
    }
  }
  return certs;
}

let cache: TrustStore | undefined;

/** Raízes e intermediárias ICP-Brasil embutidas no pacote (ver reference/icp-brasil/README.md). Cacheado. */
export function loadIcpBrasilTrustStore(): TrustStore {
  cache ??= Object.freeze({
    roots: Object.freeze(carregarDir("roots/")) as X509Certificate[],
    intermediates: Object.freeze(carregarDir("intermediates/")) as X509Certificate[],
  });
  return cache;
}
