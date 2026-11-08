import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function arquivos(dir: string): string[] {
  let out: string[] = [];
  for (const nome of readdirSync(dir)) {
    if (nome === "node_modules") continue;
    const p = join(dir, nome);
    if (statSync(p).isDirectory()) out = out.concat(arquivos(p));
    else if (/\.(ts|tsx|json|md)$/.test(nome)) out.push(p);
  }
  return out;
}

describe("codificação dos fontes", () => {
  it("todo .ts/.tsx/.json/.md de src, test e messages é UTF-8 válido", () => {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const invalidos: string[] = [];
    // Sequências típicas de UTF-8 interpretado como Latin-1 e regravado (mojibake).
    const mojibake = /Ã[\u0080-¿]|â€|â†/;
    for (const pasta of ["src", "test", "messages"]) {
      let lista: string[] = [];
      try {
        lista = arquivos(join(raiz, pasta));
      } catch {
        continue;
      }
      for (const f of lista) {
        try {
          const texto = decoder.decode(readFileSync(f));
          if (f.endsWith("encoding.test.ts")) continue; // contém o próprio padrão
          if (mojibake.test(texto)) invalidos.push(f);
        } catch {
          invalidos.push(f);
        }
      }
    }
    expect(invalidos).toEqual([]);
  });
});
