import { describe, expect, it } from "vitest";
import { mapDanfse } from "../src/documents/danfse/map.js";
import { CONJUNTOS_XSD, validarEm } from "../src/validation/xsd.js";
import { buildInfNFSe, buildNfseXml, NFSE_DEFAULTS } from "./helpers/nfse-builder.js";

const map = (o: Parameters<typeof buildInfNFSe>[0] = {}) => mapDanfse(buildInfNFSe(o));
const D = NFSE_DEFAULTS;
const pis = (tpRetPisCofins: string) => ({
  tribFed: { piscofins: { CST: "01", vPis: "6.50", vCofins: "30.00", tpRetPisCofins }, vRetCSLL: "10.00" },
});

describe("serviço", () => {
  it('codTrib = "14.01.01 / <cTribMun|->"', () => {
    expect(map().codTrib).toBe("14.01.01 / -");
    expect(map({ cTribMun: "001" }).codTrib).toBe("14.01.01 / 001");
  });
  it("cNBS no formato n.nnnn.nn.nn", () => {
    expect(map().cNBS).toBe("1.2001.21.00");
    expect(map({ cNBS: undefined }).cNBS).toBe("-");
  });
  // NT-008 item 2.1: as quantidades de caracteres sugeridas não são obrigatórias; o "..." só entra no desenho, quando
  // o texto não cabe na área disponível. O mapeador mantém o texto inteiro (o XSD já limita: 600 e 2000).
  it("descCodTrib usa xTribMun quando existe e, senão, xTribNac — texto inteiro, sem truncar", () => {
    expect(map().descCodTrib).toBe(D.xTribNac);
    expect(map({ xTribMun: "Descrição municipal" }).descCodTrib).toBe("Descrição municipal");
    expect(map({ xTribNac: "x".repeat(600) }).descCodTrib).toBe("x".repeat(600));
    expect(map({ xTribNac: "" }).descCodTrib).toBe("-");
  });
  it("xDescServ — texto inteiro, sem truncar", () => {
    expect(map().xDescServ).toBe(D.xDescServ);
    expect(map({ xDescServ: "d".repeat(2000) }).xDescServ).toBe("d".repeat(2000));
  });
  it('localPrestacao = "<xLocPrestacao> / <UF> / BR"', () => {
    expect(map().localPrestacao).toBe("São Paulo / SP / BR");
  });
  it('localPrestacao no exterior = "<xLocPrestacao> / - / <cPaisPrestacao>"', () => {
    expect(map({ cLocPrestacao: undefined, cPaisPrestacao: "US", xLocPrestacao: "Estados Unidos" }).localPrestacao).toBe(
      "Estados Unidos / - / US",
    );
  });
});

describe("ISSQN (Nota 4)", () => {
  it("issqnNaoSujeito quando tribISSQN = 4 ou o grupo tribMun não existe", () => {
    expect(map().issqnNaoSujeito).toBe(false);
    expect(map({ tribMun: { tribISSQN: "4", tpRetISSQN: "1" } }).issqnNaoSujeito).toBe(true);
    expect(map({ tribMun: null }).issqnNaoSujeito).toBe(true);
  });
  it("campos do ISSQN formatados", () => {
    const m = map();
    expect(m).toMatchObject({
      tribISSQN: "Operação tributável",
      localIncid: "São Paulo / SP / BR",
      regEspTrib: "Nenhum",
      tpRetISSQN: "Não Retido",
      vBC: "R$ 1.000,00",
      pAliqAplic: "2,00%",
      vISSQN: "R$ 20,00",
      tpImunidade: "-",
      tpSusp: "-",
      nProcesso: "-",
      tpBM: "-",
      calcBM: "-",
    });
  });
  it("localIncid usa cPaisResult quando informado", () => {
    expect(map({ tribMun: { tribISSQN: "3", cPaisResult: "US", tpRetISSQN: "1" } }).localIncid).toBe("São Paulo / SP / US");
    expect(map({ cLocIncid: undefined, xLocIncid: undefined }).localIncid).toBe("-");
  });
  it("benefício, suspensão e deduções", () => {
    const m = map({
      vDR: "3.00",
      tribMun: { tribISSQN: "1", exigSusp: { tpSusp: "2", nProcesso: "1".repeat(30) }, BM: { nBM: "1".repeat(14), vRedBCBM: "4.00" }, tpRetISSQN: "2" },
      valoresNFSe: { ...D.valoresNFSe, tpBM: "2" },
    });
    expect(m.tpSusp).toBe("Exigibilidade Suspensa por Processo A...");
    expect(m.tpSusp).toHaveLength(40);
    expect(m.nProcesso).toBe("1".repeat(30));
    expect(m.tpBM).toBe("Redução da BC em %");
    expect(m.calcBM).toBe("R$ 4,00");
    expect(m.totDedRed).toBe("R$ 3,00"); // vDR + vCalcReeRepRes (0.00)
    expect(m.tpRetISSQN).toBe("Retido pelo Tomador");
  });
});

describe("Total Deduções/Reduções no leiaute 2026-10-20", () => {
  const B = {
    leiaute: "2026-10-20" as const,
    vAjusteBCISSQN: "3.00",
    valoresNFSe: { ...D.valoresNFSe, vCalcAjusteBCISSQN: "3.00" },
    ibscbs: { ...D.ibscbs!, vCalcAjusteBCIBSCBS: "1.50", vCalcAjusteBCLocImoveis: "2.25" },
  };
  it("a NFS-e sintética do leiaute novo valida no conjunto 2026-10-20 (e não no 2026-02-09)", async () => {
    expect(CONJUNTOS_XSD[0].nome).toBe("pr-20261020");
    expect(await validarEm(buildNfseXml(B), "nfse-1.01", CONJUNTOS_XSD[0])).toEqual([]);
    expect((await validarEm(buildNfseXml(B), "nfse-1.01", CONJUNTOS_XSD[1])).length).toBeGreaterThan(0);
  });
  it("totDedRed = vAjusteBCISSQN (ou vCalcAjusteBCISSQN) + vCalcAjusteBCIBSCBS + vCalcAjusteBCLocImoveis", () => {
    expect(map(B).totDedRed).toBe("R$ 6,75");
    expect(map({ ...B, vAjusteBCISSQN: undefined }).totDedRed).toBe("R$ 6,75"); // valor calculado
    expect(map({ ...B, vAjusteBCISSQN: undefined, valoresNFSe: D.valoresNFSe }).totDedRed).toBe("R$ 3,75");
    expect(map({ leiaute: "2026-10-20", ibscbs: { ...D.ibscbs!, vCalcReeRepRes: undefined } }).totDedRed).toBe("-");
  });
  it("exclRedBC soma o ajuste de BC do IBS/CBS do leiaute novo", () => {
    // vCalcAjusteBCIBSCBS 1,50 + vCalcAjusteBCLocImoveis 2,25 + vISSQN 20,00 + vPis 6,50 + vCofins 30,00
    expect(map(B).exclRedBC).toBe("R$ 60,25");
  });
  it("leiaute 2026-02-09 continua lendo vDR", () => {
    expect(map({ vDR: "3.00" }).totDedRed).toBe("R$ 3,00");
    expect(map({ valoresNFSe: { ...D.valoresNFSe, vCalcDR: "4.00" } }).totDedRed).toBe("R$ 4,00");
  });
});

describe("federal (Nota 6)", () => {
  it("com tpRetPisCofins = 1: vRetCSLL = CSLL + PIS + COFINS e vPis = vCofins = R$ 0,00", () => {
    const m = map(pis("1"));
    expect(m.vRetCSLL).toBe("R$ 46,50");
    expect(m.vPis).toBe("R$ 0,00");
    expect(m.vCofins).toBe("R$ 0,00");
    expect(m.tpRetPisCofins).toBe("PIS/COFINS Retidos");
  });
  it("com outros valores, cada campo com o próprio valor", () => {
    for (const tp of ["0", "2", "3"]) {
      const m = map(pis(tp));
      expect([m.vRetCSLL, m.vPis, m.vCofins]).toEqual(["R$ 10,00", "R$ 6,50", "R$ 30,00"]);
    }
    expect(map({ tribFed: null })).toMatchObject({ vRetCSLL: "-", vPis: "-", vCofins: "-", tpRetPisCofins: "-", vRetIRRF: "-", vRetCP: "-" });
  });
  it("exibirPisCofins false para competência 2027-01-01", () => {
    expect(map({ dCompet: "2027-01-01" }).exibirPisCofins).toBe(false);
    expect(map({ dCompet: "2026-12-31" }).exibirPisCofins).toBe(true);
  });
});

describe("IBS/CBS", () => {
  it("exclRedBC = soma de vDescIncond, vCalcReeRepRes, vISSQN, vPis e vCofins", () => {
    expect(map().exclRedBC).toBe("R$ 56,50");
    const ib = { ...D.ibscbs!, vCalcReeRepRes: "1.10" };
    expect(map({ vDescIncond: "2.00", ibscbs: ib }).exclRedBC).toBe("R$ 59,60");
  });
  it("totIbsCbs = vIBSTot + vCBS", () => {
    expect(map().totIbsCbs).toBe("R$ 9,43");
  });
  it('indOpLocal = "cIndOp / cLocalidadeIncid / xLocalidadeIncid / UF"', () => {
    expect(map().indOpLocal).toBe("100301 / 3550308 / São Paulo / SP");
  });
  it("cstClass, alíquotas e valores apurados", () => {
    expect(map()).toMatchObject({
      cstClass: "000 / 000001",
      vBCIbs: "R$ 943,50",
      redAliq: "-", // Nota 12: todas as partes ausentes
      aliqIbs: "0,10% / 0,00%",
      pAliqEfetUF: "0,10%",
      pAliqEfetMun: "0,00%",
      vIBSUF: "R$ 0,94",
      vIBSMun: "R$ 0,00",
      vIBSTot: "R$ 0,94",
      pCBS: "0,90%",
      pAliqEfetCBS: "0,90%",
      vCBS: "R$ 8,49",
      vTotNF: "R$ 1.009,43",
    });
    const ib = { ...D.ibscbs!, pRedAliqUF: "10.00", pRedAliqMun: "20.00", pRedAliqCBS: "30.00" };
    expect(map({ ibscbs: ib }).redAliq).toBe("10,00% / 20,00% / 30,00%");
    expect(map({ ibscbs: { ...D.ibscbs!, pRedAliqMun: "20.00" } }).redAliq).toBe("- / 20,00% / -");
  });
  it("sem os blocos IBSCBS os campos saem como '-'", () => {
    const m = map({ ibscbs: null, ibscbsDps: null });
    expect(m).toMatchObject({ cstClass: "-", indOpLocal: "-", vBCIbs: "-", vCBS: "-", totIbsCbs: "-", vTotNF: "-", aliqIbs: "-", redAliq: "-" });
  });
});

describe("valor total", () => {
  it("vServ, descontos, retenções, líquido", () => {
    expect(map({ vDescCond: "5.00" })).toMatchObject({
      vServ: "R$ 1.000,00",
      vDescIncond: "-",
      vDescIncondISSQN: "-",
      vDescCond: "R$ 5,00",
      vTotalRet: "-",
      vLiq: "R$ 1.000,00",
    });
  });
});

describe("Nota 12", () => {
  it('campo ausente → "-"; campo presente com 0.00 → "R$ 0,00"', () => {
    expect(map().vTotalRet).toBe("-");
    expect(map({ valoresNFSe: { ...D.valoresNFSe, vTotalRet: "0.00" } }).vTotalRet).toBe("R$ 0,00");
    expect(map({ vDescIncond: "0.00" }).vDescIncond).toBe("R$ 0,00");
    expect(map().vIBSMun).toBe("R$ 0,00");
  });
});
