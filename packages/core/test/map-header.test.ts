import { describe, expect, it } from "vitest";
import { mapDanfse } from "../src/documents/danfse/map.js";
import { descricao } from "../src/documents/danfse/map-util.js";
import { LIMITES } from "../src/documents/danfse/model.js";
import { CONJUNTOS_XSD, validarEm, validateXsd } from "../src/validation/xsd.js";
import { buildInfNFSe, buildNfseXml, NFSE_DEFAULTS } from "./helpers/nfse-builder.js";

const map = (o: Parameters<typeof buildInfNFSe>[0] = {}) => mapDanfse(buildInfNFSe(o));

describe("buildNfseXml", () => {
  it("gera NFS-e válida no XSD (conjunto 2026-02-09, o das notas de produção)", async () => {
    expect(await validarEm(buildNfseXml(), "nfse-1.01", CONJUNTOS_XSD[1])).toEqual([]);
    await expect(validateXsd(buildNfseXml(), "nfse-1.01")).resolves.toBeUndefined();
  });
  it("variante com todos os grupos opcionais também é válida", async () => {
    const xml = buildNfseXml({
      tpAmb: "2",
      chSubstda: "1".repeat(50),
      interm: { CPF: "12345678909", xNome: "INTERMEDIARIO", IM: "777" },
      toma: {
        NIF: "AB123",
        xNome: "FOREIGN CLIENT",
        end: { ext: { cPais: "US", cEndPost: "10001", xCidade: "New York", xEstProvReg: "NY" }, xLgr: "5th Ave", nro: "1", xBairro: "Manhattan" },
      },
      cObra: "OB1",
      idAtvEvt: "EV1",
      infoCompl: { idDocTec: "DT1", docRef: "DR1", xPed: "P1", xItemPed: "I1", xInfComp: "Obs" },
      vDescIncond: "1.00",
      vDescCond: "2.00",
      vDR: "3.00",
      tribMun: { tribISSQN: "1", exigSusp: { tpSusp: "1", nProcesso: "1".repeat(30) }, BM: { nBM: "1".repeat(14), vRedBCBM: "4.00" }, tpRetISSQN: "2" },
      totTrib: { pTotTribFed: "7.94", pTotTribEst: "0.00", pTotTribMun: "2.13" },
      valoresNFSe: { vCalcDR: "3.00", tpBM: "1", vCalcBM: "4.00", vBC: "990.00", pAliqAplic: "2.00", vISSQN: "19.80", vTotalRet: "19.80", vLiq: "980.20" },
      xOutInf: "Info municipal",
      ibscbsDps: { ...NFSE_DEFAULTS.ibscbsDps!, indDest: "1", dest: { CNPJ: "11222333000181", xNome: "DESTINATARIO" }, inscImobFisc: "IMOB1" },
    });
    expect(await validarEm(xml, "nfse-1.01", CONJUNTOS_XSD[1])).toEqual([]);
  });
});

describe("cabeçalho", () => {
  it('municipio = "Município: <xLocEmi> / <UF>"', () => {
    expect(map().municipio).toBe("Município: São Paulo / SP");
  });
  it('exibirMunicipioCabecalho = false quando cTribNac começa com "99"', () => {
    expect(map({ cTribNac: "990101" }).exibirMunicipioCabecalho).toBe(false);
    expect(map({ cTribNac: "140101" }).exibirMunicipioCabecalho).toBe(true);
    // o item é só os dois primeiros dígitos: "099..." ou "...99" não suprimem
    expect(map({ cTribNac: "019901" }).exibirMunicipioCabecalho).toBe(true);
  });
  it("ambGer e tpAmb como descrições", () => {
    const m = map();
    expect(m.ambGer).toBe("Sistema Nacional da NFS-e");
    expect(m.tpAmb).toBe("Produção");
    expect(map({ ambGer: "1", tpAmb: "2" })).toMatchObject({ ambGer: "Prefeitura", tpAmb: "Homologação" });
  });
  it("homologacao quando tpAmb = 2", () => {
    expect(map({ tpAmb: "2" }).homologacao).toBe(true);
    expect(map({ tpAmb: "1" }).homologacao).toBe(false);
  });
});

describe("identificação", () => {
  it('chave sem "NFS"', () => {
    expect(map().chaveAcesso).toBe(NFSE_DEFAULTS.chave);
    expect(map().chaveAcesso).toHaveLength(50);
  });
  it("dCompet DD/MM/AAAA", () => {
    expect(map({ dCompet: "2026-10-23" }).dCompet).toBe("23/10/2026");
  });
  it("dhProc e dhEmi com o horário de parede", () => {
    const m = map({ dhProc: "2026-10-23T23:47:17-03:00", dhEmi: "2026-10-23T00:05:09-03:00" });
    expect(m.dhProc).toBe("23/10/2026 23:47:17");
    expect(m.dhEmi).toBe("23/10/2026 00:05:09");
  });
  it("tpEmit, cStat e finNFSe como descrições, truncadas em 40 (37 + ...)", () => {
    const m = map();
    expect(m.tpEmit).toBe("Prestador");
    expect(m.cStat).toBe("NFS-e Gerada");
    expect(m.finNFSe).toBe("NFS-e regular");
    expect(map({ tpEmit: "3", cStat: "102" })).toMatchObject({ tpEmit: "Intermediário", cStat: "NFS-e de Decisão Judicial" });
    expect(map({ cStat: "999" }).cStat).toBe("999"); // código fora do domínio: exibe o código
    // nenhum texto de tpEmit/cStat/finNFSe passa de 40 hoje; o limite é o de LIMITES, aplicado por descricao()
    expect([LIMITES.tpEmit, LIMITES.cStat, LIMITES.finNFSe]).toEqual([13, 40, 40]);
    const t = descricao("regApTribSN", "1", LIMITES.cStat);
    expect(t).toHaveLength(40);
    expect(t.endsWith("...")).toBe(true);
    expect(descricao("cStat", undefined, LIMITES.cStat)).toBe("-");
  });
  it("nNFSe, nDPS e série", () => {
    expect(map()).toMatchObject({ nNFSe: "123", nDPS: "45", serie: "1" });
  });
  it('qrUrl em produção (tpAmb 1) === "https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=" + chave', () => {
    const m = map({ tpAmb: "1" });
    expect(m.qrUrl).toBe("https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=" + m.chaveAcesso);
  });
  it("qrUrl em produção restrita (tpAmb 2) aponta para a consulta pública da produção restrita", () => {
    const m = map({ tpAmb: "2" });
    expect(m.qrUrl).toBe("https://www.producaorestrita.nfse.gov.br/ConsultaPublica/?tpc=1&chave=" + m.chaveAcesso);
  });
  it('canhotNumChave = "nNFSe / chave"', () => {
    expect(map().canhotNumChave).toBe(`123 / ${NFSE_DEFAULTS.chave}`);
  });
});

describe("metadados", () => {
  it("chave, número, competência ISO, prestador, tomador, valor líquido e tpAmb", () => {
    expect(map().metadados).toEqual({
      chave: NFSE_DEFAULTS.chave,
      numero: "123",
      competencia: "2026-10-23",
      prestadorDoc: "12345678000195",
      prestadorNome: "OFICINA EXEMPLO SERVICOS LTDA",
      tomadorDoc: "98765432000198",
      tomadorNome: "CLIENTE EXEMPLO COMERCIO LTDA",
      valorLiquidoCentavos: 100000n,
      tpAmb: 1,
    });
  });
  it("sem tomador: tomadorDoc e tomadorNome ausentes; tpAmb 2", () => {
    const md = map({ toma: null, tpAmb: "2" }).metadados;
    expect(md).not.toHaveProperty("tomadorDoc");
    expect(md).not.toHaveProperty("tomadorNome");
    expect(md.tpAmb).toBe(2);
  });
});
