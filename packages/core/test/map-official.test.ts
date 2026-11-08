import { describe, expect, it } from "vitest";
import { detectDocument } from "../src/detect.js";
import { mapDanfse } from "../src/documents/danfse/map.js";
import type { DanfseModel } from "../src/documents/danfse/model.js";
import { DASH } from "../src/format/money.js";
import { loadXml } from "../src/xml/load.js";
import { hasPrivateFixtures, listPrivateNfse } from "./helpers/fixtures.js";
import { extractPdfText, type PdfTextItem } from "./helpers/pdf-text.js";

/** Caixa alta, sem acentos, espaços colapsados. */
const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
/** Só letras e dígitos, sem "R$". */
const compact = (s: string) => norm(s).replace(/R\$/g, "").replace(/[^A-Z0-9]/g, "");
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const MONEY = /^-?R\$ [\d.]+,\d{2}$/;
const PCT = /^\d+,\d{2,4}%$/;

/**
 * Os dois geradores oficiais divergem em pontuação (produção: "R$ 1,00", "2,00 %", "(11) 5555-1234",
 * "35.50308 / ..."; homologação: "1,00", "2,00%" ou "2,00", dígitos crus). Por isso há, além da comparação exata
 * (normalizada), um fallback:
 * - dinheiro e percentual: o número com fronteira de dígitos (não pode ser pedaço de número maior), "R$" e "%"
 *   opcionais;
 * - demais textos: forma compacta (só letras e dígitos) com no mínimo 4 caracteres, para não casar por acaso.
 * O fallback confere a presença do conteúdo, não pontuação nem posição; a conformidade de layout é dos testes do
 * renderizador. Pelo menos metade dos campos tem de casar de forma exata.
 */
function casa(valor: string, alvo: string, alvoCompacto: string): "exato" | "fallback" | null {
  const n = norm(valor);
  const numero = MONEY.test(n) ? n.replace(/^(-?)R\$ /, "$1") : PCT.test(n) ? n.slice(0, -1) : undefined;
  if (numero !== undefined) {
    const sufixo = PCT.test(n) ? "(?:\\s?%)?" : "";
    const prefixo = MONEY.test(n) ? "(?:R\\$\\s?)?" : "";
    const re = new RegExp(`(?<![\\d.,])${prefixo}${escRe(numero)}${sufixo}(?![\\d]|[.,]\\d)`);
    if (alvo.includes(n) && re.test(alvo)) return "exato";
    return re.test(alvo) ? "fallback" : null;
  }
  if (alvo.includes(n)) return "exato";
  const c = compact(valor);
  return c.length >= 4 && alvoCompacto.includes(c) ? "fallback" : null;
}

/** Descrições de domínio e textos longos (quebram linha no PDF oficial) ficam fora da comparação. */
const EXCLUIDOS = new Set([
  "ambGer", "tpAmb", "tpEmit", "cStat", "finNFSe", "prestador.opSimpNac", "prestador.regApTribSN", "tribISSQN",
  "regEspTrib", "tpImunidade", "tpSusp", "tpBM", "tpRetISSQN", "tpRetPisCofins",
  "infoCompl", "totaisAproximados", "descCodTrib",
  // Não são campos impressos com valor próprio (URL do QR Code, canhoto opcional, código cru do item 99, enum).
  "qrUrl", "canhotNumChave", "cTribNac", "destinatarioModo",
  // Verificados por partes (PARCIAIS, abaixo).
  "xDescServ", "codTrib", "municipio", "localPrestacao", "localIncid", "prestador.fone", "prestador.email",
]);

/** Parte comum aos dois geradores oficiais, para campos em que eles divergem da NT ou entre si. */
const PARCIAIS: Record<string, (m: DanfseModel) => string> = {
  // xDescServ quebra linha no PDF: os 40 primeiros caracteres.
  xDescServ: (m) => m.xDescServ.slice(0, 40),
  // NT 2.4.5 manda "nn.nn.nn / nnn"; a homologação omite " / cTribMun". Confere-se "nn.nn.nn".
  codTrib: (m) => m.codTrib.split(" / ")[0]!,
  // NT 2.4.5: "Município: CCCC / CC". Produção usa " - " e homologação omite o prefixo. Confere-se o nome.
  municipio: (m) => m.municipio.replace(/^Município: /, "").split(" / ")[0]!,
  // NT 2.4.5: "Município / UF / País" (Ex.: BR). Produção imprime "-" no país nacional. Confere-se "Município / UF".
  localPrestacao: (m) => m.localPrestacao.split(" / ").slice(0, 2).join(" / "),
  localIncid: (m) => m.localIncid.split(" / ").slice(0, 2).join(" / "),
};

/** Texto do item logo abaixo do n-ésimo rótulo (mesma coluna), ou undefined. */
function valorAbaixo(items: PdfTextItem[], rotulo: string, n = 0): string | undefined {
  const rotulos = items.filter((i) => norm(i.str) === norm(rotulo));
  const r = rotulos[n];
  if (!r) return undefined;
  const abaixo = items.filter((i) => Math.abs(i.x - r.x) < 3 && i.y < r.y && r.y - i.y < 15 && i.str.trim());
  abaixo.sort((a, b) => b.y - a.y);
  return abaixo[0]?.str;
}

function camposExibidos(m: DanfseModel): [string, string][] {
  const out: [string, string][] = [];
  const add = (prefixo: string, o: object) => {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "string") out.push([prefixo + k, v]);
    }
  };
  add("", m);
  for (const p of ["prestador", "tomador", "destinatario", "intermediario"] as const) {
    const v = m[p];
    if (v) add(`${p}.`, v);
  }
  return out;
}

describe.skipIf(!hasPrivateFixtures)("mapDanfse × PDF oficial (fixtures privadas)", () => {
  const notas = hasPrivateFixtures ? listPrivateNfse().filter((n) => n.officialPdf) : [];
  it("há NFS-e reais com PDF oficial", () => {
    expect(notas.length).toBeGreaterThanOrEqual(4);
  });
  // Títulos e saída só com índice: o nome do arquivo contém CNPJ/chave.
  for (const [i, nota] of notas.entries()) {
    it(`campos do modelo aparecem no PDF oficial: nota #${i + 1}`, async () => {
      const m = mapDanfse(detectDocument(loadXml(nota.xml, { maxBytes: 1_048_576 })).infNFSe);
      const { text, items } = await extractPdfText(nota.officialPdf!);
      const alvo = norm(text);
      const alvoCompacto = compact(text);
      const divergentes: string[] = [];
      let exatos = 0;
      let fallback = 0;
      const conferir = (campo: string, valor: string) => {
        if (valor === DASH || compact(valor) === "") return;
        const r = casa(valor, alvo, alvoCompacto);
        if (r === "exato") exatos++;
        else if (r === "fallback") fallback++;
        else divergentes.push(campo);
      };

      for (const [campo, valor] of camposExibidos(m)) if (!EXCLUIDOS.has(campo)) conferir(campo, valor);
      for (const [campo, parte] of Object.entries(PARCIAIS)) {
        const v = (m as unknown as Record<string, string>)[campo]!;
        if (v !== DASH) conferir(campo, parte(m));
      }
      // NT 2.4.5 dá DPS/prest/fone e DPS/prest/email; as notas reais só têm CNPJ em prest e usamos emit (brief).
      // A homologação imprime emit; a produção imprime "-". Confere-se só quando o oficial mostra um valor no
      // primeiro bloco (prestador).
      for (const [campo, rotulo] of [["fone", "Telefone"], ["email", "E-mail"]] as const) {
        const oficial = valorAbaixo(items, rotulo);
        if (oficial !== undefined && oficial.trim() !== DASH) conferir(`prestador.${campo}`, m.prestador[campo]);
      }

      // Só contagens e nomes de campo, nunca valores.
      console.log(`nota #${i + 1}: exatos=${exatos} fallback=${fallback} divergentes=${divergentes.length}`);
      expect(divergentes, `campos divergentes: ${divergentes.join(", ")}`).toEqual([]);
      expect(exatos, "menos da metade dos campos casou de forma exata").toBeGreaterThanOrEqual(fallback);
    });
  }
});
