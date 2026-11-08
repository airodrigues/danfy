import { describe, expect, it } from "vitest";
import { mapDanfse } from "../src/documents/danfse/map.js";
import { DANFSE_NT008_V102 } from "../src/layout/danfse-nt008-v1.02.js";
import type { BlockSpec, FieldSpec } from "../src/layout/spec.js";
import { buildInfNFSe } from "./helpers/nfse-builder.js";

const blocks = DANFSE_NT008_V102.blocks;
const allFields = blocks.flatMap((b) => b.fields);
const block = (id: string): BlockSpec => blocks.find((b) => b.id === id)!;
const fld = (id: string): FieldSpec => {
  const f = allFields.find((x) => x.id === id);
  if (!f) throw new Error(`campo ${id} ausente`);
  return f;
};
const geo = (f: FieldSpec) => ({ x: f.x, y: f.y, w: f.w, h: f.h });
const EPS = 0.02;

describe("layout NT-008 v1.02", () => {
  it("página e área", () => {
    expect(DANFSE_NT008_V102.page).toEqual({ w: 21.0, h: 29.7 });
    expect(DANFSE_NT008_V102.area).toEqual({ x: 0.3, y: 0.3, w: 20.4 });
  });

  it("campos com valores da NT", () => {
    expect(geo(fld("chaveAcesso"))).toEqual({ x: 0.3, y: 1.48, w: 15.3, h: 0.77 });
    expect(geo(fld("nNFSe"))).toEqual({ x: 0.3, y: 2.27, w: 5.09, h: 0.67 });
    expect(geo(fld("qr"))).toEqual({ x: 17.48, y: 1.67, w: 1.52, h: 1.52 });
    expect(geo(fld("vTotNF"))).toEqual({ x: 15.62, y: 21.59, w: 5.09, h: 0.67 });
    expect(fld("vTotNF").shaded).toBe(true);
    expect(fld("tpEmit").shaded).toBe(true);
    expect(block("canhoto").y).toBe(28.1);
  });

  it("segue o Anexo I nas divergências", () => {
    expect(geo(fld("prestador.regApTribSN"))).toMatchObject({ x: 5.41, w: 10.19 });
    expect(geo(fld("tribISSQN"))).toMatchObject({ x: 5.41, w: 5.09 });
    expect(geo(fld("localIncid"))).toMatchObject({ x: 10.51, w: 10.19 });
  });

  it("rótulos do Anexo I", () => {
    expect(fld("prestador.IM").label).toBe("Indicador Municipal (Inscrição)");
    expect(fld("tomador.ibgeCep").label).toBe("Código IBGE / CEP");
    expect(fld("vTotNF").label).toBe("VALOR LÍQUIDO DA NFS-e + IBS/CBS");
    expect(fld("vLiq").label).toBe("VALOR LÍQUIDO DA NFS-e");
    expect(fld("vServ").label).toBe("VALOR DA OPERAÇÃO / SERVIÇO");
    expect(allFields.filter((f) => f.emphasis).map((f) => f.id).sort()).toEqual(["vLiq", "vServ", "vTotNF"]);
    expect(fld("descCodTrib").label).toBeNull();
  });

  it("todo campo dentro da área útil", () => {
    for (const f of allFields) {
      expect(f.x, f.id).toBeGreaterThanOrEqual(0.3 - 1e-9);
      expect(f.x + f.w, f.id).toBeLessThanOrEqual(20.71 + 1e-9);
    }
  });

  it("nenhum par de campos da mesma linha se sobrepõe", () => {
    for (const b of blocks) {
      for (const row of b.rows) {
        for (let i = 0; i < row.length; i++) {
          for (let j = i + 1; j < row.length; j++) {
            const a = b.fields[row[i]!]!;
            const c = b.fields[row[j]!]!;
            const overlapX = Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x);
            const overlapY = Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y);
            expect(overlapX > EPS && overlapY > EPS, `${a.id} x ${c.id}`).toBe(false);
          }
        }
      }
    }
  });

  it("rows cobre cada campo exatamente uma vez", () => {
    for (const b of blocks) {
      expect(b.rows.flat().sort((p, q) => p - q)).toEqual(b.fields.map((_, i) => i));
    }
  });

  it("ids de campo únicos", () => {
    const ids = allFields.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("blocos em ordem crescente de y e sem sobreposição", () => {
    for (let i = 1; i < blocks.length; i++) {
      expect(blocks[i]!.y).toBeGreaterThan(blocks[i - 1]!.y);
      expect(blocks[i]!.y).toBeGreaterThanOrEqual(blocks[i - 1]!.y + blocks[i - 1]!.h - EPS);
    }
  });

  it("supressões conforme as Notas", () => {
    expect(block("tomador").suppressible).toBe("nota2");
    expect(block("intermediario").suppressible).toBe("nota2");
    expect(block("destinatario").suppressible).toBe("nota3");
    expect(block("issqn").suppressible).toBe("nota4");
    expect(block("canhoto").suppressible).toBe("canhoto");
    expect(block("issqn").rowSuppressible).toEqual({ 1: "nota5-row", 2: "nota5-row" });
    expect(block("federal").rowSuppressible).toEqual({ 1: "nota6-row" });
    expect(block("tomador").rowSuppressible).toEqual({ 2: "nota1-row" });
    expect(block("prestador").suppressible).toBeUndefined();
  });

  it("infoCompl termina no canhoto", () => {
    expect(geo(fld("infoCompl"))).toMatchObject({ y: 22.68, h: 5.42 });
    expect(22.68 + 5.42).toBeCloseTo(28.1, 9);
  });

  it("Endereço/E-mail é nota1-row nos quatro blocos de pessoa", () => {
    for (const id of ["prestador", "tomador", "destinatario", "intermediario"]) {
      expect(block(id).rowSuppressible?.[2], id).toBe("nota1-row");
    }
  });

  it("destinatário não tem Indicador Municipal", () => {
    expect(allFields.some((f) => f.id === "destinatario.IM")).toBe(false);
    expect(allFields.some((f) => f.id === "tomador.IM")).toBe(true);
  });

  it("growable apenas em xDescServ e infoCompl", () => {
    expect(allFields.filter((f) => f.growable).map((f) => f.id).sort()).toEqual(["infoCompl", "xDescServ"]);
  });

  it("todo acessor devolve string para um modelo sintético", () => {
    const model = mapDanfse(buildInfNFSe());
    for (const f of allFields) {
      expect(typeof f.value(model), f.id).toBe("string");
    }
    expect(fld("chaveAcesso").value(model)).toBe(model.chaveAcesso);
    expect(fld("prestador.xNome").value(model)).toBe(model.prestador.xNome);
  });
});
