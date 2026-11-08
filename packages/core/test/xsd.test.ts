import { describe, expect, it } from "vitest";
import type { DanfyError } from "../src/errors.js";
import { CONJUNTOS_XSD, validarEm, validateXsd } from "../src/validation/xsd.js";
import { hasPrivateFixtures, listPrivateNfse } from "./helpers/fixtures.js";
import { createTestCa } from "./helpers/test-ca.js";

const NS = "http://www.sped.fazenda.gov.br/nfse";
const CH = "1".repeat(50);

async function errosEm(xml: string, nome: string): Promise<unknown[]> {
  const c = CONJUNTOS_XSD.find((x) => x.nome === nome);
  if (!c) throw new Error("conjunto");
  return validarEm(xml, "nfse-1.01", c);
}

async function falha(xml: string, schema: "nfse-1.01" | "evento-1.01" = "nfse-1.01"): Promise<DanfyError> {
  try {
    await validateXsd(xml, schema);
  } catch (e) {
    return e as DanfyError;
  }
  throw new Error("não lançou");
}

describe.skipIf(!hasPrivateFixtures)("validateXsd com fixtures reais", () => {
  it("todas as NFS-e reais validam", async () => {
    const lista = listPrivateNfse();
    expect(lista.length).toBeGreaterThanOrEqual(2);
    for (const n of lista) await expect(validateXsd(n.xml, "nfse-1.01")).resolves.toBeUndefined();
  });
  it("evento real de cancelamento valida em evento-1.01", async () => {
    const ev = listPrivateNfse().find((n) => n.evento)?.evento;
    expect(ev).toBeDefined();
    await expect(validateXsd(ev as string, "evento-1.01")).resolves.toBeUndefined();
  });
});

describe.skipIf(!hasPrivateFixtures)("cada conjunto é de fato usado", () => {
  const ehHomolog = (xml: string) => xml.includes("<tpAmb>2</tpAmb>");
  it("produção válida no conjunto A (corrigido) e inválida no B", async () => {
    const prod = listPrivateNfse().filter((n) => !ehHomolog(n.xml));
    expect(prod.length).toBeGreaterThan(0);
    for (const n of prod) {
      expect(await errosEm(n.xml, "20260209")).toEqual([]);
      expect((await errosEm(n.xml, "pr-20261020")).length).toBeGreaterThan(0);
    }
  });
  it("homologação válida no conjunto B e inválida no A", async () => {
    const hom = listPrivateNfse().filter((n) => ehHomolog(n.xml));
    expect(hom.length).toBeGreaterThan(0);
    for (const n of hom) {
      expect(await errosEm(n.xml, "pr-20261020")).toEqual([]);
      expect((await errosEm(n.xml, "20260209")).length).toBeGreaterThan(0);
    }
  });
});

describe("validateXsd sintético", () => {
  const xml = `<NFSe xmlns="${NS}" versao="1.01"><infNFSe Id="NFS${CH}"><xLocEmi>SEGREDO-VALOR</xLocEmi><xLocPrestacao>OUTRO-VALOR</xLocPrestacao></infNFSe></NFSe>`;

  it("XML sem nNFSe falha com campo nNFSe", async () => {
    const e = await falha(xml);
    expect(e.codigo).toBe("XSD_INVALIDO");
    const erros = e.detalhes.erros as { campo: string; linha: number }[];
    expect(erros.length).toBeGreaterThan(0);
    expect(erros.length).toBeLessThanOrEqual(10);
    expect(erros.some((x) => x.campo.includes("nNFSe"))).toBe(true);
    expect(typeof erros[0]?.linha).toBe("number");
    expect(e.detalhes.leiautes).toEqual(["pr-20261020", "20260209"]);
  });

  it("mensagem e detalhes não contêm valores do XML", async () => {
    const e = await falha(xml);
    expect(e.message).not.toContain("SEGREDO-VALOR");
    expect(JSON.stringify(e.detalhes)).not.toContain("SEGREDO-VALOR");
    expect(JSON.stringify(e.detalhes)).not.toContain(CH);
  });
});

describe("validateXsd evento-1.01 (sintético)", () => {
  const ca = createTestCa({ leafCnpj: "11222333000181" });
  const ID = `EVT${"3".repeat(59)}`;
  const evento = (semElemento?: string): string => {
    let xml =
      `<?xml version="1.0" encoding="UTF-8"?><evento versao="1.01" xmlns="${NS}">` +
      `<infEvento Id="${ID}"><verAplic>1.0</verAplic><ambGer>2</ambGer><nSeqEvento>1</nSeqEvento>` +
      `<dhProc>2024-05-10T10:00:00-03:00</dhProc><nDFSe>1</nDFSe>` +
      `<pedRegEvento versao="1.01"><infPedReg Id="PRE${"4".repeat(56)}"><tpAmb>2</tpAmb><verAplic>1.0</verAplic>` +
      `<dhEvento>2024-05-10T09:00:00-03:00</dhEvento><CNPJAutor>11222333000181</CNPJAutor><chNFSe>${CH}</chNFSe>` +
      `<e101101><xDesc>Cancelamento de NFS-e</xDesc><cMotivo>1</cMotivo><xMotivo>Erro na emissao da nota fiscal</xMotivo></e101101>` +
      `</infPedReg></pedRegEvento></infEvento></evento>`;
    if (semElemento) xml = xml.replace(new RegExp(`<${semElemento}>[^<]*</${semElemento}>`), "");
    return ca.signXml(xml, ID);
  };

  it("evento completo é válido", async () => {
    await expect(validateXsd(evento(), "evento-1.01")).resolves.toBeUndefined();
  });

  it.each(["nSeqEvento", "dhProc", "chNFSe", "cMotivo"])("sem %s (obrigatório) -> XSD_INVALIDO com o campo", async (campo) => {
    const e = await falha(evento(campo), "evento-1.01");
    expect(e.codigo).toBe("XSD_INVALIDO");
    expect(e.detalhes.schema).toBe("evento-1.01");
    const erros = e.detalhes.erros as { campo: string; linha: number }[];
    expect(erros.length).toBeGreaterThan(0);
    expect(erros.map((x) => x.campo)).toContain(campo);
  });
});
