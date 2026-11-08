// Regressão visual: cada fixture anonimizada renderizada (sem verificar a assinatura da NFS-e) e rasterizada a
// 150 dpi deve diferir no máximo 0,1% dos pixels de test/golden/<nome>.png.
// UPDATE_GOLDEN=1 regrava as imagens de referência (exigem revisão humana antes do commit).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { renderSemAssinatura } from "../src/testing.js";
import { anonFixture } from "./helpers/fixtures.js";
import { renderPdfToPng } from "./helpers/pdf-text.js";
import { createTestCa } from "./helpers/test-ca.js";

const GOLDEN_DIR = join(dirname(fileURLToPath(import.meta.url)), "golden");
const UPDATE = process.env.UPDATE_GOLDEN === "1";
const LIMITE = 0.001;

/**
 * A assinatura do evento anonimizado deixou de ser válida e `renderSemAssinatura` ainda verifica a do evento:
 * troca a assinatura de `infEvento` por uma da CA de teste, com o CNPJ do autor fictício como signatário.
 */
function eventoReassinado(): { eventoXml: string; deps: Parameters<typeof renderSemAssinatura>[1] } {
  const xml = anonFixture("anon-evento-cancelamento.xml");
  const ini = Math.max(...[...xml.matchAll(/<Signature[\s>]/g)].map((m) => m.index));
  const fim = xml.indexOf("</Signature>", ini) + "</Signature>".length;
  const semAssinatura = xml.slice(0, ini) + xml.slice(fim);
  const id = /<infEvento[^>]*\bId="([^"]+)"/.exec(xml)![1]!;
  const cnpj = /<CNPJAutor>(\d{14})<\/CNPJAutor>/.exec(xml)![1]!;
  const ca = createTestCa({ leafCnpj: cnpj });
  return { eventoXml: ca.signXml(semAssinatura, id), deps: { trustStore: ca.store, signer: { nome: "Teste", cnpjs: [cnpj] } } };
}

function diferenca(atual: Buffer, golden: Buffer): number {
  const a = PNG.sync.read(atual);
  const g = PNG.sync.read(golden);
  if (a.width !== g.width || a.height !== g.height) return 1;
  const diff = pixelmatch(a.data, g.data, undefined, a.width, a.height, { threshold: 0.1 });
  return diff / (a.width * a.height);
}

const CASOS: { nome: string; render: () => ReturnType<typeof renderSemAssinatura> }[] = [
  { nome: "anon-prod-1", render: () => renderSemAssinatura({ xml: anonFixture("anon-prod-1.xml") }) },
  { nome: "anon-prod-2", render: () => renderSemAssinatura({ xml: anonFixture("anon-prod-2.xml") }) },
  { nome: "anon-homolog-1", render: () => renderSemAssinatura({ xml: anonFixture("anon-homolog-1.xml") }) },
  {
    nome: "anon-homolog-2-cancelada",
    render: async () => {
      const { eventoXml, deps } = eventoReassinado();
      const r = await renderSemAssinatura({ xml: anonFixture("anon-homolog-2-cancelada.xml"), eventoXml }, deps);
      expect(r.situacao).toBe("cancelada");
      expect(r.situacaoOrigem).toBe("evento");
      return r;
    },
  },
];

describe("regressão visual (golden 150 dpi)", () => {
  it.each(CASOS)("$nome", async ({ nome, render }) => {
    const png = await renderPdfToPng((await render()).pdf, 150);
    const arquivo = join(GOLDEN_DIR, `${nome}.png`);
    if (UPDATE) {
      mkdirSync(GOLDEN_DIR, { recursive: true });
      writeFileSync(arquivo, png);
      return;
    }
    expect(existsSync(arquivo), `golden ausente: rode UPDATE_GOLDEN=1 (${nome}.png)`).toBe(true);
    expect(diferenca(png, readFileSync(arquivo))).toBeLessThanOrEqual(LIMITE);
  }, 30_000);

  // Controle negativo: prova que a comparação detecta mudança real (o canhoto acrescenta um bloco no rodapé).
  it.skipIf(UPDATE)("controle negativo: anon-prod-1 com canhoto difere do golden acima do limite", async () => {
    const r = await renderSemAssinatura({ xml: anonFixture("anon-prod-1.xml"), options: { canhoto: true } });
    const png = await renderPdfToPng(r.pdf, 150);
    expect(diferenca(png, readFileSync(join(GOLDEN_DIR, "anon-prod-1.png")))).toBeGreaterThan(LIMITE);
  }, 30_000);
});
