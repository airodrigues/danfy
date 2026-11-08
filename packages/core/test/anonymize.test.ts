import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  Anonimizador,
  cnpjValido,
  cpfValido,
  planoFixtures,
  valoresSensiveis,
  vazamentos,
} from "../scripts/anonymize-lib.js";
import { renderSemAssinatura } from "../src/testing.js";
import { validateXsd } from "../src/validation/xsd.js";
import { anonFixture, hasPrivateFixtures, listPrivateNfse } from "./helpers/fixtures.js";
import { buildNfseXml, NFSE_DEFAULTS } from "./helpers/nfse-builder.js";

const NOTAS = ["anon-prod-1.xml", "anon-prod-2.xml", "anon-homolog-1.xml", "anon-homolog-2-cancelada.xml"];
const EVENTO = "anon-evento-cancelamento.xml";

const textos = (xml: string, el: string): string[] =>
  [...xml.matchAll(new RegExp(`<${el}>([^<]*)</${el}>`, "g"))].map((m) => m[1]!);
const chaveDe = (xml: string): string => /<infNFSe[^>]*\bId="NFS(\d{50})"/.exec(xml)![1]!;

describe("anonimizador (sintético)", () => {
  const emitCnpj = NFSE_DEFAULTS.emit.CNPJ;
  // cLocEmi(7) + ambGer(1) + tpInsc(1) + CNPJ do emitente(14) + nNFSe(13) + AAMM(4) + cNum(9) + DV(1)
  const CHAVE = `3550308${"2"}${"2"}${emitCnpj}${"0".repeat(12)}1${"2610"}${"123456789"}0`;
  const original = buildNfseXml({
    chave: CHAVE,
    toma: { CPF: "12345678909", xNome: "Fulano de Tal Sobrenome", fone: "21987654321", email: "fulano@real.com.br" },
  });
  const saida = new Anonimizador().anonimizar(original);

  it("troca documentos por CNPJ/CPF fictícios válidos e mantém valores monetários", () => {
    for (const c of textos(saida, "CNPJ")) expect(cnpjValido(c)).toBe(true);
    for (const c of textos(saida, "CPF")) expect(cpfValido(c)).toBe(true);
    expect(textos(saida, "CNPJ")).not.toContain(textos(original, "CNPJ")[0]);
    expect(textos(saida, "CPF")).not.toContain("12345678909");
    expect(textos(saida, "vServ")).toEqual(textos(original, "vServ"));
    expect(textos(saida, "cTribNac")).toEqual(textos(original, "cTribNac"));
  });

  it("chave fictícia de 50 dígitos com o CNPJ fictício do emitente e mesmo município/número", () => {
    const chave = chaveDe(saida);
    expect(chave).toMatch(/^\d{50}$/);
    expect(chave).not.toBe(CHAVE);
    expect(chave.slice(0, 9)).toBe(CHAVE.slice(0, 9));
    expect(chave.slice(23, 40)).toBe(CHAVE.slice(23, 40));
    expect(chave.slice(9, 23)).toBe(textos(saida, "CNPJ")[0]);
  });

  it("texto livre vira genérico do mesmo tamanho", () => {
    for (const el of ["xDescServ", "xInfComp", "xPed"]) {
      const [a] = textos(original, el);
      const [b] = textos(saida, el);
      if (a === undefined) continue;
      expect(b).not.toBe(a);
      expect(b!.length).toBe(a.length);
    }
  });

  it("verificação de vazamento: nada na saída; no original, aponta só nomes de elementos", () => {
    const sensiveis = valoresSensiveis(original);
    expect(sensiveis.length).toBeGreaterThan(0);
    expect(vazamentos(sensiveis, saida)).toEqual([]);
    const nomes = vazamentos(sensiveis, original);
    expect(nomes).toEqual(expect.arrayContaining(["CNPJ", "CPF", "xNome", "email", "fone", "infNFSe@Id"]));
    for (const n of nomes) expect(n).toMatch(/^[A-Za-z0-9]+(@[A-Za-z]+)?$/);
  });

  it("nota e evento na mesma execução recebem a mesma chave fictícia", () => {
    const anon = new Anonimizador();
    const nota = anon.anonimizar(original);
    const evento = anon.anonimizar(
      `<evento xmlns="http://www.sped.fazenda.gov.br/nfse"><chNFSe>${CHAVE}</chNFSe></evento>`,
    );
    expect(textos(evento, "chNFSe")).toEqual([chaveDe(nota)]);
  });
});

describe("fixtures anonimizadas versionadas", () => {
  it.each(NOTAS)("%s: XSD válido, CNPJs válidos e renderiza 1 página sem verificar a assinatura", async (nome) => {
    const xml = anonFixture(nome);
    await expect(validateXsd(xml, "nfse-1.01")).resolves.toBeUndefined();
    for (const c of textos(xml, "CNPJ")) expect(cnpjValido(c)).toBe(true);
    const r = await renderSemAssinatura({ xml });
    expect((await PDFDocument.load(r.pdf)).getPageCount()).toBe(1);
  });

  it("evento anonimizado: XSD válido e aponta para a chave da nota cancelada", async () => {
    const xml = anonFixture(EVENTO);
    await expect(validateXsd(xml, "evento-1.01")).resolves.toBeUndefined();
    expect(textos(xml, "chNFSe")).toEqual([chaveDe(anonFixture("anon-homolog-2-cancelada.xml"))]);
    for (const c of textos(xml, "CNPJAutor")) expect(cnpjValido(c)).toBe(true);
  });
});

describe.skipIf(!hasPrivateFixtures)("fixtures anonimizadas × originais privadas (vazamento)", () => {
  it("nenhum valor original não estrutural aparece no arquivo anonimizado correspondente", () => {
    const plano = planoFixtures(listPrivateNfse());
    expect(plano.map((p) => p.nome)).toEqual([...NOTAS, EVENTO]);
    for (const { nome, xml } of plano) {
      const sensiveis = valoresSensiveis(xml);
      expect(sensiveis.length, nome).toBeGreaterThan(0);
      // Em falha, a mensagem cita só o arquivo e os nomes dos elementos.
      expect({ nome, vazamentos: vazamentos(sensiveis, anonFixture(nome)) }).toEqual({ nome, vazamentos: [] });
    }
  });

  it("CNPJs e chaves originais não aparecem em nenhuma fixture anonimizada", () => {
    const originais = new Set<string>();
    for (const n of listPrivateNfse()) {
      originais.add(n.chave);
      for (const c of textos(n.xml, "CNPJ")) originais.add(c);
    }
    const todas = [...NOTAS, EVENTO].map(anonFixture).join("\n");
    const achados = [...originais].filter((v) => todas.includes(v)).length;
    expect(achados).toBe(0);
  });
});
