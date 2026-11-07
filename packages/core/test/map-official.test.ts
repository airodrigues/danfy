import { describe, expect, it } from "vitest";
import { detectDocument } from "../src/detect.js";
import { mapDanfse } from "../src/documents/danfse/map.js";
import type { DanfseModel } from "../src/documents/danfse/model.js";
import { DASH } from "../src/format/money.js";
import { loadXml } from "../src/xml/load.js";
import { hasPrivateFixtures, listPrivateNfse } from "./helpers/fixtures.js";
import { extractPdfText } from "./helpers/pdf-text.js";

/** Caixa alta, sem acentos, espaços colapsados. */
const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
/**
 * Forma compacta: só letras e dígitos, sem "R$". Os dois geradores oficiais divergem em pontuação
 * (produção: "R$ 1,00", "2,00 %", "(11) 5555-1234", "35.50308 / ..."; homologação: "1,00", "2,00%", dígitos crus).
 * É permissiva de propósito: confere a presença do conteúdo, não a pontuação nem a posição; valores curtos
 * (ex.: série "1") casam trivialmente. A conformidade de layout é verificada nos testes do renderizador.
 */
const compact = (s: string) => norm(s).replace(/R\$/g, "").replace(/[^A-Z0-9]/g, "");

/** Descrições de domínio e textos longos (quebram linha no PDF oficial) ficam fora da comparação. */
const EXCLUIDOS = new Set([
  "ambGer", "tpAmb", "tpEmit", "cStat", "finNFSe", "prestador.opSimpNac", "prestador.regApTribSN", "tribISSQN",
  "regEspTrib", "tpImunidade", "tpSusp", "tpBM", "tpRetISSQN", "tpRetPisCofins",
  "infoCompl", "totaisAproximados", "descCodTrib", "xDescServ",
  // NT 2.4.5, Cabeçalho: "Informar 'Município: CCCC / CC'". O PDF de produção usa " - " e o de homologação omite o
  // prefixo "Município:".
  "municipio",
  // NT 2.4.5, Local da Prestação: "Município / UF / País ... utilizar o código de 2 dígitos ... Ex.: BR". O PDF de
  // produção imprime "-" no país de prestação nacional; o de homologação imprime o código (como aqui).
  "localPrestacao", "localIncid",
  // Não são campos impressos com valor próprio (URL do QR Code e o canhoto opcional).
  "qrUrl", "canhotNumChave",
  // Enum de controle do layout, não é texto impresso.
  "destinatarioModo",
  // Verificado à parte (abaixo): o PDF de homologação omite " / cTribMun", que a NT 2.4.5 manda exibir ("nn.nn.nn / nnn").
  "codTrib",
  // NT 2.4.5 traz o caminho DPS/prest/fone e DPS/prest/email; as notas reais só têm CNPJ em prest e o brief manda
  // usar emit. O PDF de homologação mostra emit/fone e emit/email; o de produção imprime "-".
  "prestador.fone", "prestador.email",
]);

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
  for (const nota of notas) {
    it(`campos do modelo aparecem no PDF oficial: ${nota.name}`, async () => {
      const m = mapDanfse(detectDocument(loadXml(nota.xml, { maxBytes: 1_048_576 })).infNFSe);
      const { text } = await extractPdfText(nota.officialPdf!);
      const alvo = norm(text);
      const alvoCompacto = compact(text);
      const divergentes: string[] = [];
      for (const [campo, valor] of camposExibidos(m)) {
        if (valor === DASH || EXCLUIDOS.has(campo)) continue;
        if (!alvo.includes(norm(valor)) && !alvoCompacto.includes(compact(valor))) divergentes.push(campo);
      }
      // xDescServ quebra linha no PDF: os 40 primeiros caracteres normalizados.
      if (m.xDescServ !== DASH && !alvo.includes(norm(m.xDescServ).slice(0, 40))) divergentes.push("xDescServ");
      // codTrib: ao menos o código nacional "nn.nn.nn".
      if (m.codTrib !== DASH && !alvo.includes(norm(m.codTrib.split(" / ")[0]!))) divergentes.push("codTrib");
      // Só nomes de campo na mensagem, nunca valores.
      expect(divergentes, `campos divergentes: ${divergentes.join(", ")}`).toEqual([]);
    });
  }
});
