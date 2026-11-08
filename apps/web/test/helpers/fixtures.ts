import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const pasta = join(aqui, "../../../../packages/core/test/fixtures/anon");

/** Lê um XML anonimizado do núcleo (nunca de fixtures-private). */
export function lerFixture(nome: string): Uint8Array {
  return new Uint8Array(readFileSync(join(pasta, nome)));
}

export function lerFixtureTexto(nome: string): string {
  return readFileSync(join(pasta, nome), "utf8");
}

export const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
