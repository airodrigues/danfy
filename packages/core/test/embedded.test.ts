import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GERADOS_DIR, gerarEmbutidos } from "../scripts/gen-embedded.js";
import { XSD_SETS } from "../src/reference/generated/xsd-sets.js";
import { ICP_BRASIL_INTERMEDIATES, ICP_BRASIL_ROOTS } from "../src/reference/generated/icp-brasil.js";
import { ARIMO_BOLD, ARIMO_REGULAR, LOGO_NFSE_PNG } from "../src/reference/assets.js";
import { CONJUNTOS_XSD } from "../src/validation/xsd.js";

// O checkout pode trocar LF por CRLF (core.autocrlf); o conteúdo gerado é sempre LF.
const lf = (s: string): string => s.replace(/\r\n/g, "\n");

describe("recursos embutidos gerados (scripts/gen-embedded.ts)", () => {
  it("regenerar produz exatamente os arquivos versionados (rode `pnpm --filter @danfy/core gen-embedded`)", () => {
    const esperado = gerarEmbutidos();
    expect(readdirSync(GERADOS_DIR).sort()).toEqual(Object.keys(esperado).sort());
    for (const [nome, conteudo] of Object.entries(esperado)) {
      const atual = lf(readFileSync(join(GERADOS_DIR, nome), "utf8"));
      expect(atual === conteudo, `src/reference/generated/${nome} desatualizado`).toBe(true);
    }
  });

  it("cabeçalho 'gerado — não editar'", () => {
    for (const conteudo of Object.values(gerarEmbutidos())) expect(conteudo.startsWith("// gerado — não editar.")).toBe(true);
  });

  it("todo conjunto de CONJUNTOS_XSD está embutido com os esquemas principais e incluídos", () => {
    for (const c of CONJUNTOS_XSD) {
      const arquivos = Object.keys(XSD_SETS[c.dir] ?? {});
      for (const f of ["NFSe_v1.01.xsd", "evento_v1.01.xsd", "tiposComplexos_v1.01.xsd", "tiposEventos_v1.01.xsd", "tiposSimples_v1.01.xsd", "xmldsig-core-schema.xsd"]) {
        expect(arquivos, `${c.dir}/${f}`).toContain(f);
      }
    }
  });

  it("trust store embutido: 8 raízes e 176 intermediárias", () => {
    expect(ICP_BRASIL_ROOTS).toHaveLength(8);
    expect(ICP_BRASIL_INTERMEDIATES).toHaveLength(176);
  });

  it("xsd.ts, trust-store.ts e assets.ts não leem disco nem montam URL em tempo de execução", () => {
    for (const f of ["../src/validation/xsd.ts", "../src/validation/trust-store.ts", "../src/reference/assets.ts"]) {
      const src = readFileSync(new URL(f, import.meta.url), "utf8");
      expect(src, f).not.toMatch(/node:fs|readFileSync|readdirSync|readFile\(|new URL\(|import\.meta\.url/);
    }
  });

  it("assets embutidos são idênticos, byte a byte, aos arquivos de origem", () => {
    const ref = (f: string): Buffer => readFileSync(new URL("../src/reference/" + f, import.meta.url));
    expect(Buffer.from(LOGO_NFSE_PNG).equals(ref("logo-nfse.png"))).toBe(true);
    expect(Buffer.from(ARIMO_REGULAR).equals(ref("fonts/Arimo-Regular.ttf"))).toBe(true);
    expect(Buffer.from(ARIMO_BOLD).equals(ref("fonts/Arimo-Bold.ttf"))).toBe(true);
  });
});
