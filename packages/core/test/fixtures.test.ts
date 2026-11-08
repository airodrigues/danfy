import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  hasPrivateFixtures,
  listPrivateNfse,
  verificarFixturesPrivadas,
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

describe("REQUIRE_PRIVATE_FIXTURES", () => {
  it("sem a variável, a ausência só pula; com =1, a ausência é falha", () => {
    expect(verificarFixturesPrivadas(false, {})).toBe(false);
    expect(verificarFixturesPrivadas(true, {})).toBe(true);
    expect(verificarFixturesPrivadas(true, { REQUIRE_PRIVATE_FIXTURES: "1" })).toBe(true);
    expect(() => verificarFixturesPrivadas(false, { REQUIRE_PRIVATE_FIXTURES: "1" })).toThrow(/fixtures-private/);
  });
});

describe.skipIf(!hasPrivateFixtures)("fixtures privadas", () => {
  const notas = hasPrivateFixtures ? listPrivateNfse() : [];
  it("lista ao menos 4 NFS-e", () => {
    expect(notas.length).toBeGreaterThanOrEqual(4);
  });
  it("cada item tem PDF oficial", () => {
    notas.forEach((n, i) => expect(n.officialPdf, `nota #${i + 1}`).toBeDefined());
  });
  it("exatamente 1 item com evento", () => {
    expect(notas.filter((n) => n.evento !== undefined)).toHaveLength(1);
  });
  it("chaves têm 50 dígitos", () => {
    notas.forEach((n, i) => expect(n.chave, `nota #${i + 1}`).toMatch(/^\d{50}$/));
  });
  it("evento corresponde à chave da nota", () => {
    const n = notas.find((x) => x.evento !== undefined);
    const ch = /<chNFSe>\s*(\d{50})\s*<\/chNFSe>/.exec(n?.evento ?? "")?.[1];
    expect(ch).toBe(n?.chave);
  });
});
