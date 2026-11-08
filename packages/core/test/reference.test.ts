import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ARIMO_BOLD, ARIMO_REGULAR, LOGO_NFSE_PNG } from "../src/reference/assets.js";
import { DOMAIN_XSD_TYPE, ROTULOS_EXIBICAO, domain, domainCodes, domainXsd, type DomainName } from "../src/reference/domains.js";
import { MUNICIPIOS_TOTAL, getMunicipio, ufFromCMun } from "../src/reference/ibge.js";
import { CONJUNTOS_XSD } from "../src/validation/xsd.js";

const XSD_ROOT = new URL("../src/reference/xsd/", import.meta.url);
const nomes = Object.keys(DOMAIN_XSD_TYPE) as DomainName[];

// Texto do tiposSimples de cada conjunto (do mais novo para o mais antigo; ver teste de ordem).
const simples = CONJUNTOS_XSD.map((c) =>
  readFileSync(new URL(`${c.dir}/tiposSimples_v1.01.xsd`, XSD_ROOT), "utf8"),
);

function corpoDoTipo(xsd: string, tipo: string): string | undefined {
  const i = xsd.indexOf(`<xs:simpleType name="${tipo}"`);
  if (i < 0) return undefined;
  return xsd.slice(i, xsd.indexOf("</xs:simpleType>", i));
}
function enumeracoes(xsd: string, tipo: string): string[] {
  const corpo = corpoDoTipo(xsd, tipo) ?? "";
  return [...corpo.matchAll(/<xs:enumeration value="([^"]*)"/g)].map((m) => m[1]!);
}
/** Linhas "código - texto;" (ou "código) texto;") da documentação do tipo. */
function linhasDoc(xsd: string, tipo: string): Map<string, string> {
  const corpo = corpoDoTipo(xsd, tipo) ?? "";
  const doc = /<xs:documentation[^>]*>([^]*?)<\/xs:documentation>/.exec(corpo)?.[1] ?? "";
  const mapa = new Map<string, string>();
  for (const l of doc.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s*[-–)]\s*(.+?)\s*[;.]?\s*$/.exec(l);
    if (m) mapa.set(m[1]!, m[2]!);
  }
  return mapa;
}
const norm = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();

describe("IBGE", () => {
  it("tabela com 5571 municípios", () => {
    expect(MUNICIPIOS_TOTAL).toBe(5571);
  });
  it("getMunicipio", () => {
    expect(getMunicipio("3550308")).toEqual({ nome: "SÃO PAULO", uf: "SP" });
    expect(getMunicipio("5300108")?.uf).toBe("DF");
    expect(getMunicipio("0000000")).toBeUndefined();
    expect(getMunicipio("constructor")).toBeUndefined();
  });
  it("ufFromCMun", () => {
    expect(ufFromCMun("4106902")).toBe("PR");
    expect(ufFromCMun("3500000")).toBe("SP"); // fora da tabela: pelos 2 primeiros dígitos
    expect(ufFromCMun("9900000")).toBe("-");
  });
});

describe("domínios", () => {
  it("CONJUNTOS_XSD está ordenado do mais novo para o mais antigo", () => {
    expect(CONJUNTOS_XSD.map((c) => c.nome)).toEqual(["pr-20261020", "20260209"]);
  });
  it("valores fixados", () => {
    expect(domain("tpEmit", "1")).toBe("Prestador");
    expect(domain("tpRetPisCofins", "1")).toBe("PIS/COFINS Retidos");
    expect(domain("tpEmit", "99")).toBeUndefined();
  });
  it("cStat não mapeia nenhuma situação de cancelamento", () => {
    for (const c of domainCodes("cStat")) expect(domain("cStat", c)).not.toMatch(/cancel/i);
    expect(domainCodes("cStat").sort()).toEqual(["100", "102", "103", "107"]);
  });
  it.each(nomes)("%s: todos os códigos do XSD (união dos conjuntos) presentes, sem extras", (nome) => {
    const tipo = DOMAIN_XSD_TYPE[nome];
    const uniao = new Set(simples.flatMap((x) => enumeracoes(x, tipo)));
    expect(uniao.size).toBeGreaterThan(0);
    expect(domainCodes(nome).sort()).toEqual([...uniao].sort());
  });
  it.each(nomes)("%s: descrição igual ao texto do XSD mais novo (exceto caixa/acentos)", (nome) => {
    const tipo = DOMAIN_XSD_TYPE[nome];
    const doc = simples.map((x) => linhasDoc(x, tipo)).reduce((a, m) => {
      for (const [k, v] of m) if (!a.has(k)) a.set(k, v);
      return a;
    }, new Map<string, string>());
    for (const c of domainCodes(nome)) {
      expect(doc.has(c), `${nome} ${c} sem texto no XSD`).toBe(true);
      expect(norm(domainXsd(nome, c)!)).toBe(norm(doc.get(c)!));
    }
  });
});

describe("rótulos de exibição", () => {
  it("tpBM", () => {
    expect(domain("tpBM", "1")).toBe("Isenção");
    expect(domain("tpBM", "2")).toBe("Redução da BC em %");
    expect(domain("tpBM", "3")).toBe("Redução da BC em R$");
    expect(domain("tpBM", "4")).toBe("Alíquota Diferenciada");
  });
  it("cada chave de override existe na enumeração do XSD (união)", () => {
    for (const [nome, mapa] of Object.entries(ROTULOS_EXIBICAO) as [DomainName, Record<string, string>][]) {
      const uniao = new Set(simples.flatMap((x) => enumeracoes(x, DOMAIN_XSD_TYPE[nome])));
      for (const k of Object.keys(mapa)) expect(uniao.has(k), `${nome} ${k}`).toBe(true);
    }
  });
  const MARCADOR = /'[a-z]+[A-Z]\w*'|\b(?:pp|v|aliq)[A-Za-z]*BM\b/;
  it("a varredura de marcadores detecta marcadores e poupa rótulos limpos", () => {
    for (const s of ["Redução em ppBM %", "vInfoBM", "aliqDifBM", "Redução em 'ppBM' %"])
      expect(s).toMatch(MARCADOR);
    for (const s of ["Isenção", "Redução da BC em %", "Redução da BC em R$"])
      expect(s).not.toMatch(MARCADOR);
  });
  it("nenhum texto exibido contém nomes de campo do XSD", () => {
    for (const nome of nomes)
      for (const c of domainCodes(nome))
        expect(domain(nome, c), `${nome} ${c}`).not.toMatch(MARCADOR);
  });
});

describe("assets", () => {
  it("fontes TTF", () => {
    for (const f of [ARIMO_REGULAR, ARIMO_BOLD]) {
      expect(f).toBeInstanceOf(Uint8Array);
      expect([...f.slice(0, 4)]).toEqual([0x00, 0x01, 0x00, 0x00]);
    }
  });
  it("logo PNG", () => {
    expect([...LOGO_NFSE_PNG.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });
});
