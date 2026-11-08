import { describe, expect, it } from "vitest";
import { DanfyError } from "../src/errors.js";
import { parseEvento } from "../src/documents/danfse/event.js";
import { loadIcpBrasilTrustStore } from "../src/validation/trust-store.js";
import { hasPrivateFixtures, listPrivateNfse } from "./helpers/fixtures.js";
import { createTestCa } from "./helpers/test-ca.js";

const MAX = 1_048_576;
const CNPJ = "11222333000181";
const CHAVE = "1".repeat(50);
const OUTRA = "2".repeat(50);
const ca = createTestCa({ leafCnpj: CNPJ });
const signer = { nome: "Teste", cnpjs: [CNPJ] };
const opts = { maxBytes: MAX, signer };

const E101101 =
  "<e101101><xDesc>Cancelamento de NFS-e</xDesc><cMotivo>1</cMotivo><xMotivo>Erro na emissao da nota fiscal</xMotivo></e101101>";
const E105102 = `<e105102><xDesc>Cancelamento de NFS-e por Substituição</xDesc><cMotivo>01</cMotivo><xMotivo>Desenquadramento do Simples</xMotivo><chSubstituta>${OUTRA}</chSubstituta></e105102>`;
const E101103 =
  "<e101103><xDesc>Solicitação de Análise Fiscal para Cancelamento de NFS-e</xDesc><cMotivo>1</cMotivo><xMotivo>Erro na emissao da nota fiscal</xMotivo></e101103>";

const E105104 =
  "<e105104><xDesc>Cancelamento de NFS-e Deferido por Análise Fiscal</xDesc><CPFAgTrib>12345678909</CPFAgTrib>" +
  "<nProcAdm>2024001</nProcAdm><cMotivo>1</cMotivo><xMotivo>Cancelamento extemporaneo deferido</xMotivo></e105104>";
const E105105 =
  "<e105105><xDesc>Cancelamento de NFS-e Indeferido por Análise Fiscal</xDesc><CPFAgTrib>12345678909</CPFAgTrib>" +
  "<nProcAdm>2024001</nProcAdm><cMotivo>1</cMotivo><xMotivo>Cancelamento extemporaneo indeferido</xMotivo></e105105>";
const E305101 =
  "<e305101><xDesc>Cancelamento de NFS-e por Ofício</xDesc><CPFAgTrib>12345678909</CPFAgTrib>" +
  "<nProcAdm>2024002</nProcAdm><xProcAdm>Processo administrativo de cancelamento</xProcAdm></e305101>";

function evento(corpo: string, chave = CHAVE): string {
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?><evento versao="1.01" xmlns="http://www.sped.fazenda.gov.br/nfse">` +
    `<infEvento Id="EVT${"3".repeat(59)}"><verAplic>1.0</verAplic><ambGer>2</ambGer><nSeqEvento>1</nSeqEvento>` +
    `<dhProc>2024-05-10T10:00:00-03:00</dhProc><nDFSe>1</nDFSe>` +
    `<pedRegEvento versao="1.01"><infPedReg Id="PRE${"4".repeat(56)}"><tpAmb>2</tpAmb><verAplic>1.0</verAplic>` +
    `<dhEvento>2024-05-10T09:00:00-03:00</dhEvento><CNPJAutor>${CNPJ}</CNPJAutor><chNFSe>${chave}</chNFSe>${corpo}` +
    `</infPedReg></pedRegEvento></infEvento></evento>`;
  return ca.signXml(xml, `EVT${"3".repeat(59)}`);
}

async function erro(p: Promise<unknown>): Promise<DanfyError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(DanfyError);
    return e as DanfyError;
  }
  throw new Error("esperava falha");
}

describe("parseEvento (sintético)", () => {
  it("cancelamento -> cancelada", async () => {
    await expect(parseEvento(evento(E101101), CHAVE, ca.store, opts)).resolves.toBe("cancelada");
  });
  it("aceita Uint8Array", async () => {
    await expect(parseEvento(new TextEncoder().encode(evento(E101101)), CHAVE, ca.store, opts)).resolves.toBe("cancelada");
  });
  it("BOM e espaços iniciais: decodificação única, parseia normalmente (Uint8Array e string)", async () => {
    const xml = String.fromCharCode(10, 32, 32) + evento(E101101);
    const comBom = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(xml)]);
    await expect(parseEvento(comBom, CHAVE, ca.store, opts)).resolves.toBe("cancelada");
    await expect(parseEvento(String.fromCharCode(0xfeff) + xml, CHAVE, ca.store, opts)).resolves.toBe("cancelada");
  });
  it("substituição -> substituida", async () => {
    await expect(parseEvento(evento(E105102), CHAVE, ca.store, opts)).resolves.toBe("substituida");
  });
  it("chave de outra nota -> CHAVE_DIVERGENTE", async () => {
    const e = await erro(parseEvento(evento(E101101), OUTRA, ca.store, opts));
    expect(e.codigo).toBe("EVENTO_INVALIDO");
    expect(e.detalhes.motivo).toBe("CHAVE_DIVERGENTE");
  });
  it("assinatura adulterada -> ASSINATURA", async () => {
    const adulterado = evento(E101101).replace("Erro na emissao", "Erro na emissaX");
    const e = await erro(parseEvento(adulterado, CHAVE, ca.store, opts));
    expect(e.codigo).toBe("EVENTO_INVALIDO");
    expect(e.detalhes.motivo).toBe("ASSINATURA");
  });
  it("signatário fora da política (padrão é o Sistema Nacional) -> ASSINATURA", async () => {
    const e = await erro(parseEvento(evento(E101101), CHAVE, ca.store, { maxBytes: MAX }));
    expect(e.detalhes.motivo).toBe("ASSINATURA");
  });
  it("cancelamento deferido por análise fiscal (e105104) -> cancelada", async () => {
    await expect(parseEvento(evento(E105104), CHAVE, ca.store, opts)).resolves.toBe("cancelada");
  });
  it("cancelamento por ofício (e305101) -> cancelada", async () => {
    await expect(parseEvento(evento(E305101), CHAVE, ca.store, opts)).resolves.toBe("cancelada");
  });
  it("cancelamento indeferido por análise fiscal (e105105) -> TIPO", async () => {
    const e = await erro(parseEvento(evento(E105105), CHAVE, ca.store, opts));
    expect(e.codigo).toBe("EVENTO_INVALIDO");
    expect(e.detalhes.motivo).toBe("TIPO");
  });
  it("chNFSe trocada depois da assinatura -> ASSINATURA (antes da comparação de chave)", async () => {
    const assinado = evento(E101101, OUTRA);
    const trocado = assinado.replace(`<chNFSe>${OUTRA}</chNFSe>`, `<chNFSe>${CHAVE}</chNFSe>`);
    expect(trocado).not.toBe(assinado);
    const e = await erro(parseEvento(trocado, CHAVE, ca.store, opts));
    expect(e.codigo).toBe("EVENTO_INVALIDO");
    expect(e.detalhes.motivo).toBe("ASSINATURA");
  });
  it("elemento do evento trocado depois da assinatura (indeferido -> deferido) -> ASSINATURA", async () => {
    const assinado = evento(E105105);
    const trocado = assinado.replace(/<e105105>[\s\S]*<\/e105105>/, E105104);
    expect(trocado).toContain("<e105104>");
    const e = await erro(parseEvento(trocado, CHAVE, ca.store, opts));
    expect(e.codigo).toBe("EVENTO_INVALIDO");
    expect(e.detalhes.motivo).toBe("ASSINATURA");
  });
  it("outro tipo de evento -> TIPO", async () => {
    const e = await erro(parseEvento(evento(E101103), CHAVE, ca.store, opts));
    expect(e.codigo).toBe("EVENTO_INVALIDO");
    expect(e.detalhes.motivo).toBe("TIPO");
  });
  it("XML malformado -> MALFORMADO", async () => {
    const e = await erro(parseEvento("<evento", CHAVE, ca.store, opts));
    expect(e.detalhes).toEqual({ motivo: "MALFORMADO", causa: "PARSE" });
    expect(e.cause).toBeInstanceOf(DanfyError);
  });
  it("arquivo grande -> MALFORMADO, causa ARQUIVO_GRANDE", async () => {
    const e = await erro(parseEvento(evento(E101101), CHAVE, ca.store, { ...opts, maxBytes: 10 }));
    expect(e.detalhes).toEqual({ motivo: "MALFORMADO", causa: "ARQUIVO_GRANDE" });
  });
  it("DTD -> MALFORMADO, causa DTD; UTF-8 inválido -> causa ENCODING", async () => {
    const dtd = await erro(parseEvento('<!DOCTYPE evento [<!ENTITY x "y">]><evento/>', CHAVE, ca.store, opts));
    expect(dtd.detalhes).toEqual({ motivo: "MALFORMADO", causa: "DTD" });
    const bytes = new Uint8Array([0x3c, 0x61, 0x3e, 0xff, 0x3c, 0x2f, 0x61, 0x3e]);
    const enc = await erro(parseEvento(bytes, CHAVE, ca.store, opts));
    expect(enc.detalhes).toEqual({ motivo: "MALFORMADO", causa: "ENCODING" });
  });
  it("raiz diferente de evento -> MALFORMADO", async () => {
    const e = await erro(parseEvento('<NFSe xmlns="http://www.sped.fazenda.gov.br/nfse"/>', CHAVE, ca.store, opts));
    expect(e.detalhes.motivo).toBe("MALFORMADO");
  });
  it("fora do XSD -> XSD", async () => {
    const e = await erro(parseEvento(evento(E101101).replace("<verAplic>1.0</verAplic>", ""), CHAVE, ca.store, opts));
    expect(e.detalhes.motivo).toBe("XSD");
  });
});

describe.skipIf(!hasPrivateFixtures)("parseEvento com evento real", () => {
  const lista = hasPrivateFixtures ? listPrivateNfse() : [];
  const comEvento = lista.find((n) => n.evento);
  const store = loadIcpBrasilTrustStore();

  it("evento real de cancelamento -> cancelada", async () => {
    expect(comEvento).toBeDefined();
    await expect(parseEvento(comEvento!.evento!, comEvento!.chave, store, { maxBytes: MAX })).resolves.toBe("cancelada");
  });
  it("o mesmo evento com a chave de outra fixture -> CHAVE_DIVERGENTE", async () => {
    const outra = lista.find((n) => n.chave !== comEvento!.chave)!;
    const e = await erro(parseEvento(comEvento!.evento!, outra.chave, store, { maxBytes: MAX }));
    expect(e.detalhes.motivo).toBe("CHAVE_DIVERGENTE");
  });
});
