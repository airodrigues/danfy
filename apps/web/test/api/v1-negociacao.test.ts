import { renderSemAssinatura } from "@danfy/core/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OPTIONS } from "../../src/app/api/v1/danfse/route";
import { handleApiDanfse, prefereJson } from "../../src/server/api/danfse";
import { criarChave } from "../../src/server/identity/api-keys";
import { criarDepsDeTeste, type DepsDeTeste } from "../helpers/deps";
import { lerFixture } from "../helpers/fixtures";

let d: DepsDeTeste;
let chave: string;

beforeAll(async () => {
  d = await criarDepsDeTeste();
  chave = (await criarChave(d.db, { orgId: d.orgId, nome: "n", por: d.userId })).chave;
});
afterAll(() => d.banco.fechar());

const pedido = (accept?: string) =>
  new Request("http://localhost/api/v1/danfse", {
    method: "POST",
    body: lerFixture("anon-prod-1.xml") as BodyInit,
    headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/xml", ...(accept ? { Accept: accept } : {}) },
  });

describe("negociação de Accept", () => {
  it.each([
    [null, false],
    ["application/pdf", false],
    ["*/*", false],
    ["application/json", true],
    ["application/json;q=0", false],
    ["application/pdf, application/json;q=0.5", false],
    ["application/json, application/pdf;q=0.5", true],
    ["application/json, */*;q=0.1", true],
    ["application/pdf;q=0.4, application/json;q=0.4", true],
    ["APPLICATION/JSON ; Q=1", true],
  ])("%s -> json=%s", (accept, esperado) => {
    expect(prefereJson(accept)).toBe(esperado);
  });

  it("q=0 devolve PDF na prática", async () => {
    const r = await handleApiDanfse(pedido("application/json;q=0"), d);
    expect(r.headers.get("content-type")).toBe("application/pdf");
  });
});

describe("Content-Disposition", () => {
  it("chave hostil (CR/LF/aspas) cai no nome genérico", async () => {
    const deps = {
      ...d,
      render: async (input: Parameters<typeof renderSemAssinatura>[0]) => {
        const r = await renderSemAssinatura(input);
        return { ...r, metadados: { ...r.metadados, chave: '1"\r\nX-Evil: 1' } };
      },
    };
    const r = await handleApiDanfse(pedido(), deps);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="DANFSe.pdf"');
    expect(r.headers.get("x-evil")).toBeNull();
  });
});

describe("rota", () => {
  it("OPTIONS exportado responde 405 sem CORS", () => {
    const r = OPTIONS();
    expect(r.status).toBe(405);
    expect(r.headers.get("access-control-allow-origin")).toBeNull();
  });
});
