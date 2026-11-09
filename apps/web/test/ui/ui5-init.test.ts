import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "../../src");
const ISENTOS = new Set(["ui/app/ui5-init.ts", "ui/app/ui5-config.ts", "ui/app/ui5-idioma.ts"]);

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? arquivos(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

// Todo módulo que usa UI5 importa ui5-init ANTES de qualquer outro import: senão o UI5 faz o boot sem
// configuração e sem os carregadores de idioma, e tenta baixar CLDR de uma CDN (bloqueada pela CSP).
describe("ordem de inicialização do UI5", () => {
  it("ui5-init é o primeiro import de todo módulo que importa @ui5/", () => {
    const fora: string[] = [];
    for (const f of arquivos(SRC)) {
      const rel = relative(SRC, f).replaceAll("\\", "/");
      if (ISENTOS.has(rel)) continue;
      const fonte = readFileSync(f, "utf8");
      if (!/from "@ui5\/|import "@ui5\//.test(fonte)) continue;
      const primeiro = fonte.split("\n").find((l) => l.startsWith("import "));
      if (!primeiro || !/^import "(\.{1,2}\/)+(ui\/app\/)?ui5-init";$/.test(primeiro.trim())) fora.push(rel);
    }
    expect(fora).toEqual([]);
  });
});
