import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { exigirAmbienteDeTeste } from "../src/testing.js";

describe("@danfy/core/testing só em testes", () => {
  it("aceita NODE_ENV=test ou VITEST; recusa o resto com mensagem clara", () => {
    expect(() => exigirAmbienteDeTeste({ NODE_ENV: "test" })).not.toThrow();
    expect(() => exigirAmbienteDeTeste({ VITEST: "true" })).not.toThrow();
    for (const env of [{}, { NODE_ENV: "production" }, { NODE_ENV: "development" }, { VITEST: "" }]) {
      expect(() => exigirAmbienteDeTeste(env)).toThrow(/@danfy\/core\/testing só pode ser importado em testes/);
    }
  });

  it("importar fora de teste lança no carregamento do módulo (processo filho sem VITEST/NODE_ENV)", () => {
    const tsx = pathToFileURL(createRequire(import.meta.url).resolve("tsx/esm")).href;
    const alvo = new URL("../src/testing.ts", import.meta.url).href;
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([k]) => k !== "NODE_ENV" && !k.startsWith("VITEST")),
    );
    const script = `import(${JSON.stringify(alvo)}).then(() => console.log("IMPORTOU"), (e) => { console.log("RECUSOU: " + e.message); process.exit(3); });`;
    const r = spawnSync(process.execPath, ["--import", tsx, "--input-type=module", "-e", script], {
      encoding: "utf8",
      env,
      timeout: 60_000,
    });
    expect(r.stdout, r.stderr).toContain("RECUSOU: @danfy/core/testing só pode ser importado em testes");
    expect(r.status).toBe(3);
  }, 60_000);
});
