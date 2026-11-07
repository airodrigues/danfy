import { describe, expect, it } from "vitest";
import { mapDanfse } from "../src/documents/danfse/map.js";
import { buildInfNFSe, NFSE_DEFAULTS, type PessoaOpts } from "./helpers/nfse-builder.js";

const map = (o: Parameters<typeof buildInfNFSe>[0] = {}) => mapDanfse(buildInfNFSe(o));
const dps = NFSE_DEFAULTS.ibscbsDps!;
const ext: PessoaOpts = {
  NIF: "US-998877",
  xNome: "FOREIGN CLIENT INC",
  end: { ext: { cPais: "US", cEndPost: "10001", xCidade: "New York", xEstProvReg: "NY" }, xLgr: "5th Avenue", nro: "350", xBairro: "Midtown" },
};

describe("prestador", () => {
  it("prestador usa emit quando DPS/prest só tem CNPJ", () => {
    const p = map().prestador;
    expect(p.doc).toBe("12.345.678/0001-95");
    expect(p.xNome).toBe("OFICINA EXEMPLO SERVICOS LTDA");
    expect(p.fone).toBe("1133334444");
    expect(p.email).toBe("contato@exemplo.com.br");
    expect(p.IM).toBe("-");
    expect(p.opSimpNac).toBe("Não Optante");
    expect(p.regApTribSN).toBe("-");
  });
  it("prestador com dados próprios na DPS não usa emit (emitente é outra pessoa)", () => {
    const p = map({
      tpEmit: "2",
      prest: { CPF: "12345678909", xNome: "PROFISSIONAL AUTONOMO", IM: "555",
        end: { nac: { cMun: "3304557", CEP: "20040002" }, xLgr: "RUA PRIMEIRO DE MARCO", nro: "10", xBairro: "CENTRO" } },
    }).prestador;
    expect(p.doc).toBe("123.456.789-09");
    expect(p.xNome).toBe("PROFISSIONAL AUTONOMO");
    expect(p.IM).toBe("555");
    expect(p.municipioUf).toBe("RIO DE JANEIRO / RJ");
    expect(p.fone).toBe("-");
    expect(map({ tpEmit: "2", prest: { CNPJ: "11222333000181" } }).prestador.xNome).toBe("-");
  });
  it("endereço = xLgr, nro, xCpl, xBairro (truncado em 80)", () => {
    expect(map().prestador.endereco).toBe("RUA DAS FLORES, 100, CENTRO");
    const e = map({ emit: { ...NFSE_DEFAULTS.emit, end: { ...NFSE_DEFAULTS.emit.end, xCpl: "SALA 4" } } });
    expect(e.prestador.endereco).toBe("RUA DAS FLORES, 100, SALA 4, CENTRO");
    expect(map().tomador!.endereco).toBe("AVENIDA BRASIL, 2000, ALPHAVILLE");
    const longo = map({ toma: { ...NFSE_DEFAULTS.toma!, end: { ...NFSE_DEFAULTS.toma!.end!, xLgr: "A".repeat(90) } } });
    expect(longo.tomador!.endereco).toHaveLength(80);
    expect(longo.tomador!.endereco).toBe("A".repeat(77) + "...");
  });
  it("municipioUf pelo IBGE", () => {
    expect(map().prestador.municipioUf).toBe("SÃO PAULO / SP");
    expect(map().tomador!.municipioUf).toBe("BARUERI / SP");
  });
  it('ibgeCep = "nnnnnnn / nn.nnn-nnn"', () => {
    expect(map().prestador.ibgeCep).toBe("3550308 / 01.310-100");
    expect(map().tomador!.ibgeCep).toBe("3505708 / 06.454-000");
  });
  it("nome e e-mail truncados em 80", () => {
    const m = map({ toma: { ...NFSE_DEFAULTS.toma!, xNome: "N".repeat(100), email: `${"e".repeat(70)}@exemplo.com.br` } });
    expect(m.tomador!.xNome).toBe("N".repeat(77) + "...");
    expect(m.tomador!.email).toHaveLength(80);
  });
});

describe("tomador e intermediário", () => {
  it("exterior (endExt) → xCidade e cEndPost", () => {
    const t = map({ toma: ext }).tomador!;
    expect(t.municipioUf).toBe("New York / NY");
    expect(t.ibgeCep).toBe("- / 10001");
    expect(t.endereco).toBe("5th Avenue, 350, Midtown");
    // Nota 12: composto com todas as partes ausentes → "-"
    const semPostal = { ...ext, end: { ...ext.end!, ext: { ...ext.end!.ext!, cEndPost: "" } } };
    expect(map({ toma: semPostal }).tomador!.ibgeCep).toBe("-");
  });
  it("NIF", () => {
    expect(map({ toma: ext }).tomador!.doc).toBe("US-998877");
    expect(map({ toma: { cNaoNIF: "1", xNome: "SEM NIF" } }).tomador!.doc).toBe("-");
  });
  it("tomador sem endereço: campos de endereço em '-'", () => {
    const t = map({ toma: { CPF: "12345678909", xNome: "PESSOA FISICA" } }).tomador!;
    expect(t).toMatchObject({ doc: "123.456.789-09", municipioUf: "-", ibgeCep: "-", endereco: "-", email: "-", fone: "-" });
  });
  it("intermediário informado", () => {
    const i = map({ interm: { CNPJ: "11222333000181", xNome: "INTERMEDIARIO LTDA", IM: "9988" } }).intermediario!;
    expect(i).toMatchObject({ doc: "11.222.333/0001-81", xNome: "INTERMEDIARIO LTDA", IM: "9988" });
    expect(map().intermediario).toBeNull();
  });
});

describe("destinatário (Notas 2 e 3)", () => {
  it("indDest=0 → proprio_tomador", () => {
    const m = map({ ibscbsDps: { ...dps, indDest: "0" } });
    expect(m.destinatarioModo).toBe("proprio_tomador");
    expect(m.destinatario).toBeNull();
  });
  it("indDest=1 com dest → informado", () => {
    const m = map({ ibscbsDps: { ...dps, indDest: "1", dest: { CNPJ: "11222333000181", xNome: "DESTINATARIO SA", fone: "1140001000" } } });
    expect(m.destinatarioModo).toBe("informado");
    expect(m.destinatario).toMatchObject({ doc: "11.222.333/0001-81", xNome: "DESTINATARIO SA", fone: "1140001000", IM: "-" });
  });
  it("indDest=1 sem dest → nao_identificado", () => {
    const m = map({ ibscbsDps: { ...dps, indDest: "1" } });
    expect(m.destinatarioModo).toBe("nao_identificado");
    expect(m.destinatario).toBeNull();
  });
  it("sem o bloco IBSCBS da DPS o destinatário não é deduzido como o próprio tomador", () => {
    const m = map({ ibscbsDps: null });
    expect(m.destinatarioModo).toBe("nao_identificado");
    expect(m.destinatario).toBeNull();
  });
  it("sem toma → tomador null", () => {
    expect(map({ toma: null }).tomador).toBeNull();
  });
});
