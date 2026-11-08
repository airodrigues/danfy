import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { describe, expect, expectTypeOf, it } from "vitest";
import { render } from "../src/render.js";
import * as publico from "../src/index.js";
import { renderSemAssinatura } from "../src/testing.js";
import { DanfyError } from "../src/errors.js";
import { loadIcpBrasilTrustStore } from "../src/validation/trust-store.js";
import { hasPrivateFixtures, listPrivateNfse } from "./helpers/fixtures.js";
import { buildNfseXml, NFSE_DEFAULTS } from "./helpers/nfse-builder.js";
import { extractPdfText } from "./helpers/pdf-text.js";
import { createTestCa } from "./helpers/test-ca.js";

const CNPJ = "11222333000181";
const ca = createTestCa({ leafCnpj: CNPJ });
const signer = { nome: "Teste", cnpjs: [CNPJ] };
const CHAVE = NFSE_DEFAULTS.chave;

function nfseAssinada(o: Parameters<typeof buildNfseXml>[0] = {}): string {
  const semStub = buildNfseXml(o).replace(/<Signature[\s\S]*<\/Signature>/, "");
  return ca.signXml(semStub, `NFS${CHAVE}`);
}

function evento(corpo: string, chave = CHAVE): string {
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?><evento versao="1.01" xmlns="http://www.sped.fazenda.gov.br/nfse">` +
    `<infEvento Id="EVT${"3".repeat(59)}"><verAplic>1.0</verAplic><ambGer>2</ambGer><nSeqEvento>1</nSeqEvento>` +
    `<dhProc>2026-10-24T10:00:00-03:00</dhProc><nDFSe>1</nDFSe>` +
    `<pedRegEvento versao="1.01"><infPedReg Id="PRE${"4".repeat(56)}"><tpAmb>2</tpAmb><verAplic>1.0</verAplic>` +
    `<dhEvento>2026-10-24T09:00:00-03:00</dhEvento><CNPJAutor>${CNPJ}</CNPJAutor><chNFSe>${chave}</chNFSe>${corpo}` +
    `</infPedReg></pedRegEvento></infEvento></evento>`;
  return ca.signXml(xml, `EVT${"3".repeat(59)}`);
}
const CANCELAMENTO =
  "<e101101><xDesc>Cancelamento de NFS-e</xDesc><cMotivo>1</cMotivo><xMotivo>Erro na emissao da nota fiscal</xMotivo></e101101>";

const deps = { trustStore: ca.store, signer };

async function erro(p: Promise<unknown>): Promise<DanfyError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(DanfyError);
    return e as DanfyError;
  }
  throw new Error("esperava falha");
}

describe("render (sintético)", () => {
  it("NFS-e assinada pela CA de teste -> sucesso", async () => {
    const xml = nfseAssinada();
    const r = await render({ xml }, deps);
    expect(Buffer.from(r.pdf.slice(0, 5)).toString()).toBe("%PDF-");
    expect(r.situacao).toBe("normal");
    expect(r.situacaoOrigem).toBeNull();
    expect(r.metadados.chave).toBe(CHAVE);
    expect(r.xmlSha256).toBe(createHash("sha256").update(xml, "utf8").digest("hex"));
    expect(r.layoutVersao).toBe(publico.LAYOUT_VERSAO);
    expect(r.motorVersao).toBe(publico.MOTOR_VERSAO);
    expect(Number.isInteger(r.duracaoMs)).toBe(true);
    expect(r.avisos).toEqual([]);
  });

  it("aceita Uint8Array e o hash é dos bytes", async () => {
    const bytes = new TextEncoder().encode(nfseAssinada());
    const r = await render({ xml: bytes }, deps);
    expect(r.xmlSha256).toBe(createHash("sha256").update(bytes).digest("hex"));
  });

  it("signatário fora da política -> ASSINATURA_INVALIDA", async () => {
    const e = await erro(render({ xml: nfseAssinada() }, { trustStore: ca.store }));
    expect(e.codigo).toBe("ASSINATURA_INVALIDA");
  });

  it("DPS -> TIPO_NAO_SUPORTADO", async () => {
    const xml = '<?xml version="1.0" encoding="UTF-8"?><DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.01"/>';
    const e = await erro(render({ xml }, deps));
    expect(e.codigo).toBe("TIPO_NAO_SUPORTADO");
  });

  it("arquivo acima de maxBytes -> ARQUIVO_GRANDE", async () => {
    const e = await erro(render({ xml: nfseAssinada(), options: { maxBytes: 100 } }, deps));
    expect(e.codigo).toBe("ARQUIVO_GRANDE");
  });

  it("evento de cancelamento + situacao normal -> cancelada/evento", async () => {
    const r = await render({ xml: nfseAssinada(), eventoXml: evento(CANCELAMENTO), options: { situacao: "normal" } }, deps);
    expect(r.situacao).toBe("cancelada");
    expect(r.situacaoOrigem).toBe("evento");
    expect(r.avisos).toEqual([]);
  });

  it("evento prevalece sobre situação manual divergente, com aviso", async () => {
    const r = await render(
      { xml: nfseAssinada(), eventoXml: evento(CANCELAMENTO), options: { situacao: "substituida" } },
      deps,
    );
    expect(r.situacao).toBe("cancelada");
    expect(r.avisos).toEqual(["SITUACAO_MANUAL_IGNORADA"]);
  });

  it("evento de outra nota -> EVENTO_INVALIDO", async () => {
    const e = await erro(render({ xml: nfseAssinada(), eventoXml: evento(CANCELAMENTO, "2".repeat(50)) }, deps));
    expect(e.codigo).toBe("EVENTO_INVALIDO");
  });

  it("sem evento e situacao substituida -> manual", async () => {
    const r = await render({ xml: nfseAssinada(), options: { situacao: "substituida" } }, deps);
    expect(r.situacao).toBe("substituida");
    expect(r.situacaoOrigem).toBe("manual");
  });

  it("usa o medidor: a descrição longa ocupa a altura liberada e sai inteira, sem '...'", async () => {
    // ~10 linhas: com metade da altura liberada (sem medidor) não caberia; pela necessidade medida, cabe.
    const xDescServ = "Prestação de serviços de manutenção preventiva e corretiva conforme contrato vigente. ".repeat(17).trim();
    const r = await render({ xml: nfseAssinada({ xDescServ }) }, deps);
    const linhas = (await extractPdfText(r.pdf)).items
      .map((i) => i.str.trim())
      .filter((t) => t.length >= 5 && xDescServ.includes(t.replace(/\.\.\.$/, "")));
    expect(linhas.length).toBeGreaterThan(5);
    expect(linhas.some((t) => t.endsWith("..."))).toBe(false);
    expect(linhas.join(" ")).toBe(xDescServ);
  });

  it("canhoto é aceito", async () => {
    const r = await render({ xml: nfseAssinada(), options: { canhoto: true } }, deps);
    expect(r.pdf.byteLength).toBeGreaterThan(1000);
  });
});

describe("adulteração e eventos", () => {
  it("NFS-e sintética adulterada -> ASSINATURA_INVALIDA", async () => {
    const xml = nfseAssinada();
    const adulterado = xml.replace(/<vServ>(\d)/, (_m, d: string) => `<vServ>${d === "9" ? "8" : "9"}`);
    expect(adulterado).not.toBe(xml);
    const e = await erro(render({ xml: adulterado }, deps));
    expect(e.codigo).toBe("ASSINATURA_INVALIDA");
  });
  it("evento com BOM e espaços iniciais passa pelo render", async () => {
    const ev = String.fromCharCode(0xfeff, 32, 10) + evento(CANCELAMENTO);
    const r = await render({ xml: nfseAssinada(), eventoXml: ev }, deps);
    expect(r.situacao).toBe("cancelada");
  });
  it("renderSemAssinatura ainda verifica o evento (adulterado -> EVENTO_INVALIDO)", async () => {
    const ev = evento(CANCELAMENTO).replace("Erro na emissao", "Erro na emissaX");
    const e = await erro(renderSemAssinatura({ xml: buildNfseXml(), eventoXml: ev }, deps));
    expect(e.codigo).toBe("EVENTO_INVALIDO");
    expect(e.detalhes.motivo).toBe("ASSINATURA");
  });
});

describe("validação de options.situacao", () => {
  it("valor desconhecido -> TypeError antes de qualquer processamento (nem o XML é lido)", async () => {
    for (const situacao of ["talvez", "", "CANCELADA", null, 1]) {
      const options = { situacao } as unknown as publico.RenderOptions;
      const p = render({ xml: "isto não é XML", options });
      await expect(p).rejects.toThrow(TypeError);
      await expect(p).rejects.toThrow("situacao inválida");
      await expect(p).rejects.not.toBeInstanceOf(DanfyError);
    }
  });
  it("valores válidos e ausência continuam aceitos", async () => {
    const xml = nfseAssinada();
    for (const situacao of ["normal", "cancelada", "substituida", undefined] as const) {
      const r = await render({ xml, options: { situacao } }, deps);
      expect(r.situacao).toBe(situacao ?? "normal");
    }
  });
});

describe("renderSemAssinatura", () => {
  it("renderiza fixture sem assinatura válida", async () => {
    const r = await renderSemAssinatura({ xml: buildNfseXml() });
    expect(r.metadados.chave).toBe(CHAVE);
  });
  it("render normal recusa a mesma fixture", async () => {
    const e = await erro(render({ xml: buildNfseXml() }, deps));
    expect(e.codigo).toBe("ASSINATURA_INVALIDA");
  });
});

describe("API pública", () => {
  it("tipos exportados", () => {
    expectTypeOf<publico.RenderOptions>().toEqualTypeOf<NonNullable<publico.RenderInput["options"]>>();
    expectTypeOf<publico.RenderOptions>().toHaveProperty("canhoto");
    expectTypeOf<publico.RenderOptions>().toHaveProperty("locale");
    expectTypeOf<keyof publico.RenderOptions>().toEqualTypeOf<"situacao" | "canhoto" | "maxBytes" | "locale">();
    expectTypeOf<keyof publico.RenderDeps>().toEqualTypeOf<"trustStore" | "signer">();
    expectTypeOf<publico.RenderResult>().toHaveProperty("avisos");
    expectTypeOf<publico.DocumentoMetadados>().toHaveProperty("chave");
    expectTypeOf<publico.SignerPolicy>().toHaveProperty("cnpjs");
    expectTypeOf<publico.TrustStore>().not.toBeAny();
    expectTypeOf<publico.ErrorCode>().toEqualTypeOf<"ERRO_INTERNO" | Exclude<publico.ErrorCode, "ERRO_INTERNO">>();
    expectTypeOf<publico.Locale>().toEqualTypeOf<"pt-BR" | "en">();
  });
  it("index.ts não exporta renderSemAssinatura", () => {
    expect("renderSemAssinatura" in publico).toBe(false);
    expect(Object.keys(publico).sort()).toEqual(
      ["DanfyError", "LAYOUT_VERSAO", "MOTOR_VERSAO", "loadIcpBrasilTrustStore", "mensagem", "render"].sort(),
    );
  });
  it("package.json expõe ./testing", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(pkg.exports["./testing"]).toBeDefined();
    expect(pkg.exports["."]).toBeDefined();
  });
});

describe.skipIf(!hasPrivateFixtures)("render (fixtures reais)", () => {
  const notas = hasPrivateFixtures ? listPrivateNfse() : [];
  const store = hasPrivateFixtures ? loadIcpBrasilTrustStore() : undefined;

  // Títulos e saída só com índice: o nome do arquivo contém CNPJ/chave.
  it.each(notas.map((n, i) => [i + 1, n] as const))("nota #%d -> PDF de 1 página", async (i, n) => {
    const inicio = performance.now();
    const r = await render({ xml: n.xml, ...(n.evento ? { eventoXml: n.evento } : {}) }, { trustStore: store! });
    console.info(`render nota #${i}: ${Math.round(performance.now() - inicio)} ms`);
    expect(r.metadados.chave).toBe(n.chave);
    expect(r.xmlSha256).toBe(createHash("sha256").update(n.xml, "utf8").digest("hex"));
    expect((await PDFDocument.load(r.pdf)).getPageCount()).toBe(1);
  }, 30_000);

  it("nota cancelada com evento real -> cancelada/evento", async () => {
    const n = notas.find((x) => x.evento);
    expect(n).toBeDefined();
    const r = await render({ xml: n!.xml, eventoXml: n!.evento! }, { trustStore: store! });
    expect(r.situacao).toBe("cancelada");
    expect(r.situacaoOrigem).toBe("evento");
    const { text } = await extractPdfText(r.pdf);
    expect(text).toContain("CANCELADA");
    expect(text).toContain("NFS-e SEM VALIDADE JURÍDICA");
  }, 30_000);

  it("XML real adulterado -> ASSINATURA_INVALIDA", async () => {
    const n = notas[0]!;
    const adulterado = n.xml.replace(/<vServ>(\d)/, (_m, d: string) => `<vServ>${d === "9" ? "8" : "9"}`);
    expect(adulterado).not.toBe(n.xml);
    const e = await erro(render({ xml: adulterado }, { trustStore: store! }));
    expect(e.codigo).toBe("ASSINATURA_INVALIDA");
  }, 30_000);
});
