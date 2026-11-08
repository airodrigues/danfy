import { describe, expect, it } from "vitest";
import { detectDocument } from "../src/detect.js";
import type { DanfyError } from "../src/errors.js";
import { loadXml } from "../src/xml/load.js";
import { hasPrivateFixtures, listPrivateNfse } from "./helpers/fixtures.js";

const opts = { maxBytes: 1_048_576 };
const NS = "http://www.sped.fazenda.gov.br/nfse";
const NFE_NS = "http://www.portalfiscal.inf.br/nfe";
const CH = "1".repeat(50);
const det = (xml: string) => detectDocument(loadXml(xml, opts));
const fail = (xml: string): DanfyError => {
  try { det(xml); } catch (e) { return e as DanfyError; }
  throw new Error("não lançou");
};

describe("detectDocument", () => {
  it("NFSe com Id válido", () => {
    const r = det(`<NFSe xmlns="${NS}"><infNFSe Id="NFS${CH}"/></NFSe>`);
    expect(r.tipo).toBe("nfse");
    expect(r.chave).toBe(CH);
    expect(r.infNFSe.localName).toBe("infNFSe");
  });
  it("DPS", () => {
    const e = fail(`<DPS xmlns="${NS}"><infDPS/></DPS>`);
    expect(e.codigo).toBe("TIPO_NAO_SUPORTADO");
    expect(e.detalhes.motivo).toBe("DPS");
  });
  it.each(["nfeProc", "NFe"])("NF-e %s", (root) => {
    const e = fail(`<${root} xmlns="${NFE_NS}"/>`);
    expect(e.codigo).toBe("TIPO_NAO_SUPORTADO");
    expect(e.detalhes.motivo).toBe("NFE55");
  });
  it("raiz desconhecida", () => {
    expect(fail(`<foo/>`).detalhes.motivo).toBe("DESCONHECIDO");
  });
  it("Id fora do padrão", () => {
    for (const id of ["NFS123", `NFS${CH}9`, `XXX${CH}`]) {
      const e = fail(`<NFSe xmlns="${NS}"><infNFSe Id="${id}"/></NFSe>`);
      expect(e.codigo).toBe("XSD_INVALIDO");
      expect(e.detalhes.campo).toBe("infNFSe/@Id");
    }
  });
  it("infNFSe ausente ou não-filho direto", () => {
    expect(fail(`<NFSe xmlns="${NS}"/>`).codigo).toBe("XSD_INVALIDO");
    expect(fail(`<NFSe xmlns="${NS}"><x><infNFSe Id="NFS${CH}"/></x></NFSe>`).codigo).toBe("XSD_INVALIDO");
  });
});

describe.skipIf(!hasPrivateFixtures)("detectDocument (fixtures privadas)", () => {
  const items = hasPrivateFixtures ? listPrivateNfse() : [];
  it("todas as NFS-e são detectadas", () => {
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) {
      const r = det(it.xml);
      expect(r.tipo).toBe("nfse");
      expect(r.chave).toBe(it.chave);
      expect(r.chave).toMatch(/^\d{50}$/);
    }
  });
  it("evento é rejeitado como DESCONHECIDO", () => {
    const ev = items.find((i) => i.evento)?.evento;
    expect(ev).toBeDefined();
    const e = fail(ev!);
    expect(e.codigo).toBe("TIPO_NAO_SUPORTADO");
    expect(e.detalhes.motivo).toBe("DESCONHECIDO");
  });
});
