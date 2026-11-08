import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "../..");

describe("deps.ts", () => {
  it("só referencia variáveis de ambiente listadas em .env.example", () => {
    const exemplo = new Set(
      readFileSync(join(raiz, ".env.example"), "utf8")
        .split(/\r?\n/)
        .map((l) => /^#?\s*([A-Z][A-Z0-9_]*)=/.exec(l)?.[1])
        .filter((n): n is string => !!n),
    );
    const fonte = readFileSync(join(raiz, "src/server/deps.ts"), "utf8");
    const usados = [...fonte.matchAll(/(?:exigir\(|process\.env\[)\s*"([A-Z][A-Z0-9_]*)"/g)].map((m) => m[1]!);
    expect(usados.length).toBeGreaterThan(0);
    for (const n of usados) expect(exemplo.has(n), n).toBe(true);
  });
});
