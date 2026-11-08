import { inspect } from "node:util";
import { describe, expect, it, vi } from "vitest";

// Força o validador XSD (xmllint-wasm) a lançar um erro de biblioteca que contém o XML.
const modo = vi.hoisted(() => ({ xsdLanca: false }));
vi.mock("xmllint-wasm", async (importOriginal) => {
  const real = await importOriginal<typeof import("xmllint-wasm")>();
  return {
    ...real,
    validateXML: (args: Parameters<typeof real.validateXML>[0]) => {
      if (modo.xsdLanca) {
        const xml = args.xml as unknown as readonly { contents: string }[];
        return Promise.reject(Object.assign(new Error(`libxml2: ${xml[0]!.contents}`), { xml: xml[0]!.contents }));
      }
      return real.validateXML(args);
    },
  };
});

import { DanfyError } from "../src/errors.js";
import { parseEvento } from "../src/documents/danfse/event.js";
import { render } from "../src/render.js";
import { renderSemAssinatura } from "../src/testing.js";
import { validateXsd } from "../src/validation/xsd.js";
import { decodeXml, loadXml } from "../src/xml/load.js";
import { buildNfseXml } from "./helpers/nfse-builder.js";

const SENTINELA = "SENTINELA_7f3a9c_NAO_PODE_VAZAR";

/** O sentinela não pode aparecer em nenhuma forma de log do erro. */
function semSentinela(e: unknown): void {
  expect(e).toBeInstanceOf(DanfyError);
  const err = e as DanfyError;
  expect(JSON.stringify(err)).not.toContain(SENTINELA);
  expect(err.message).not.toContain(SENTINELA);
  expect(String(err.cause)).not.toContain(SENTINELA);
  expect(JSON.stringify(err.cause ?? null)).not.toContain(SENTINELA);
  expect(String(err.stack)).not.toContain(SENTINELA);
  expect(inspect(err, { depth: 10 })).not.toContain(SENTINELA);
  expect(inspect(err, { depth: 10, showHidden: true })).not.toContain(SENTINELA);
}

async function capturar(fn: () => unknown): Promise<unknown> {
  try {
    await fn();
  } catch (e) {
    return e;
  }
  throw new Error("esperava falha");
}

const MALFORMADOS = [
  `<NFSe xmlns="http://www.sped.fazenda.gov.br/nfse"><a>${SENTINELA}<b></a></NFSe>`,
  `<NFSe xmlns="http://www.sped.fazenda.gov.br/nfse" ${SENTINELA}="1" ${SENTINELA}="2"/>`,
  `<NFSe xmlns="http://www.sped.fazenda.gov.br/nfse"><${SENTINELA}>&${SENTINELA};</${SENTINELA}></NFSe>`,
  `<NFSe xmlns="http://www.sped.fazenda.gov.br/nfse">${SENTINELA}</NFSe><${SENTINELA}/>`,
  `<NFSe xmlns:x="${SENTINELA}" xmlns="http://www.sped.fazenda.gov.br/nfse"><y:${SENTINELA}/></NFSe>`,
];

describe("DanfyError não carrega texto do XML (seguro para log)", () => {
  it.each(MALFORMADOS.map((x, i) => [i + 1, x] as const))("erro do parser #%d: loadXml e render", async (_i, xml) => {
    semSentinela(await capturar(() => loadXml(xml, { maxBytes: 1_048_576 })));
    semSentinela(await capturar(() => render({ xml })));
    semSentinela(await capturar(() => render({ xml: new TextEncoder().encode(xml) })));
  });

  it("UTF-8 inválido (erro do TextDecoder)", async () => {
    const bytes = new Uint8Array([...new TextEncoder().encode(`<a>${SENTINELA}`), 0xff, 0xfe]);
    semSentinela(await capturar(() => decodeXml(bytes)));
  });

  it("evento malformado", async () => {
    const store = { roots: [], intermediates: [] };
    const xml = `<evento xmlns="http://www.sped.fazenda.gov.br/nfse"><a>${SENTINELA}</evento>`;
    semSentinela(await capturar(() => parseEvento(xml, "1".repeat(50), store, { maxBytes: 1_048_576 })));
  });

  it("erro lançado pelo xmllint-wasm com o XML na mensagem vira ERRO_INTERNO com cause { name }", async () => {
    modo.xsdLanca = true;
    try {
      const e = await capturar(() => validateXsd(`<NFSe>${SENTINELA}</NFSe>`, "nfse-1.01"));
      semSentinela(e);
      expect((e as DanfyError).codigo).toBe("ERRO_INTERNO");
      expect((e as DanfyError).cause).toEqual({ name: "Error" });
      const r = await capturar(() => renderSemAssinatura({ xml: buildNfseXml().replace("</NFSe>", `<!-- ${SENTINELA} --></NFSe>`) }));
      semSentinela(r);
    } finally {
      modo.xsdLanca = false;
    }
  });
});
