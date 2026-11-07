import { describe, expect, it } from "vitest";
import { mapDanfse } from "../src/documents/danfse/map.js";
import { CONJUNTOS_XSD, validarEm } from "../src/validation/xsd.js";
import { buildInfNFSe, buildNfseXml, NFSE_DEFAULTS } from "./helpers/nfse-builder.js";

const map = (o: Parameters<typeof buildInfNFSe>[0] = {}) => mapDanfse(buildInfNFSe(o));
const SUBST = "3".repeat(50);
const LEI = "Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012";

describe("informações complementares (Notas 7 a 10)", () => {
  it('ordem e prefixos exatos, separados por " | "', () => {
    const m = map({
      chSubstda: SUBST,
      cObra: "OB-1",
      idAtvEvt: "EV-9",
      infoCompl: { idDocTec: "DT-5", docRef: "REF-2", xPed: "PED-7", xItemPed: "IT-8", xInfComp: "Observação livre" },
      xOutInf: "Info da prefeitura",
      ibscbsDps: { ...NFSE_DEFAULTS.ibscbsDps!, inscImobFisc: "IMOB-3" },
    });
    expect(m.infoCompl).toBe(
      [
        "Inf. Cont.: Observação livre",
        `NFS-e Subst.: ${SUBST}`,
        "Doc. Ref.: REF-2",
        "Cod. Obra: OB-1",
        "Insc. Imob.: IMOB-3",
        "Cod. Evt.: EV-9",
        "Doc. Tec.: DT-5",
        "Núm. Ped.: PED-7",
        "Item Ped.: IT-8",
        "Inf. A. T. Mun.: Info da prefeitura",
      ].join(" | "),
    );
  });
  it("só os itens presentes entram; sem nenhum item → '-'", () => {
    expect(map().infoCompl).toBe("Inf. Cont.: Serviço executado na sede do prestador | Núm. Ped.: PED-778");
    expect(map({ infoCompl: null }).infoCompl).toBe("-");
  });
  it("truncamento só em infoCompl (1997 + ...)", () => {
    const m = map({ infoCompl: { xInfComp: "x".repeat(2000) } });
    expect(m.infoCompl).toHaveLength(2000);
    expect(m.infoCompl).toBe(`Inf. Cont.: ${"x".repeat(1997 - 12)}...`);
    expect(m.totaisAproximados).toBe(`${LEI}: Federais: R$ 79,45 ; Estaduais: R$ 0,00 ; Municipais: R$ 21,37`);
  });
  it("totaisAproximados = linha fixa com os valores do totTrib", () => {
    expect(map().totaisAproximados).toBe(
      "Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012: Federais: R$ 79,45 ; Estaduais: R$ 0,00 ; Municipais: R$ 21,37",
    );
    expect(map().infoCompl).not.toContain("Totais Aproximados");
  });
  it("totaisAproximados em percentual quando o XML traz pTotTrib", () => {
    const m = map({ totTrib: { pTotTribFed: "7.94", pTotTribEst: "0.00", pTotTribMun: "2.13" } });
    expect(m.totaisAproximados).toBe(`${LEI}: Federais: 7,94% ; Estaduais: 0,00% ; Municipais: 2,13%`);
  });
  it("optante do Simples Nacional (pTotTribSN): linha fixa com um único percentual", async () => {
    const o = { totTrib: { pTotTribSN: "6.00" } };
    expect(await validarEm(buildNfseXml(o), "nfse-1.01", CONJUNTOS_XSD[1])).toEqual([]);
    expect(map(o).totaisAproximados).toBe(`${LEI}: Simples Nacional: 6,00%`);
  });
  it('quando o XML não traz totTrib, os três valores saem como "-" mas a linha existe', () => {
    const esperado = `${LEI}: Federais: - ; Estaduais: - ; Municipais: -`;
    expect(map({ totTrib: null }).totaisAproximados).toBe(esperado);
    expect(map({ totTrib: "indTotTrib" }).totaisAproximados).toBe(esperado);
  });
});
