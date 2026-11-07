import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  hasPrivateFixtures,
  listPrivateNfse,
} from "./helpers/fixtures.js";
import { LAYOUT_VERSAO, MOTOR_VERSAO } from "../src/version.js";

describe("versões", () => {
  it("LAYOUT_VERSAO", () => {
    expect(LAYOUT_VERSAO).toBe("danfse-nt008-v1.02");
  });
  it("MOTOR_VERSAO igual ao package.json", () => {
    const pkg = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version: string };
    expect(MOTOR_VERSAO).toBe(pkg.version);
  });
});

describe.skipIf(!hasPrivateFixtures)("fixtures privadas", () => {
  const notas = hasPrivateFixtures ? listPrivateNfse() : [];
  it("lista ao menos 4 NFS-e", () => {
    expect(notas.length).toBeGreaterThanOrEqual(4);
  });
  it("cada item tem PDF oficial", () => {
    for (const n of notas) expect(n.officialPdf, n.name).toBeDefined();
  });
  it("exatamente 1 item com evento", () => {
    expect(notas.filter((n) => n.evento !== undefined)).toHaveLength(1);
  });
  it("chaves têm 50 dígitos", () => {
    for (const n of notas) expect(n.chave, n.name).toMatch(/^\d{50}$/);
  });
  it("evento corresponde à chave da nota", () => {
    const n = notas.find((x) => x.evento !== undefined);
    const ch = /<chNFSe>\s*(\d{50})\s*<\/chNFSe>/.exec(n?.evento ?? "")?.[1];
    expect(ch).toBe(n?.chave);
  });
});
