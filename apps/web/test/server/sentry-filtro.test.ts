import { describe, expect, it } from "vitest";
import { filtrarEventoSentry } from "../../src/server/sentry-filtro";

describe("filtrarEventoSentry", () => {
  it("remove corpo, cookies, authorization/cookie e IP; mantém o resto", () => {
    const e = filtrarEventoSentry({
      message: "falhou",
      request: {
        url: "https://x/y",
        data: "<NFSe>...</NFSe>",
        cookies: { a: "b" },
        headers: { Authorization: "Bearer x", Cookie: "sb=1", "user-agent": "ua" },
      },
      user: { id: "u1", ip_address: "1.2.3.4" },
      extra: { xml: "<NFSe>...</NFSe>", ok: "fica", n: 3 },
    });
    expect(e).not.toBeNull();
    expect(e!.request).not.toHaveProperty("data");
    expect(e!.request).not.toHaveProperty("cookies");
    expect(e!.request!.headers).toEqual({ "user-agent": "ua" });
    expect(e!.user).not.toHaveProperty("ip_address");
    expect(e!.extra).toEqual({ ok: "fica", n: 3 });
  });

  it.each(["<NFSe", "<infNFSe", "<evento", "%PDF-1.7"])(
    "remove strings com %s em extra, breadcrumbs e mensagens",
    (marca) => {
      const e = filtrarEventoSentry({
        message: `erro ${marca} x`,
        exception: { values: [{ type: "Error", value: `v ${marca}` }] },
        extra: { a: { b: [`z${marca}`] }, c: "limpo" },
        breadcrumbs: [
          { message: `bc ${marca}`, data: { x: marca } },
          { message: "ok", data: { y: "ok" } },
        ],
      });
      expect(JSON.stringify(e)).not.toContain(marca);
      expect(e!.extra).toMatchObject({ c: "limpo" });
      expect(e!.breadcrumbs!.some((b) => b.message === "ok")).toBe(true);
    },
  );

  it("mensagem de log (logentry) também é limpa", () => {
    const e = filtrarEventoSentry({ logentry: { message: "x <NFSe y", params: ["<infNFSe"] } });
    expect(JSON.stringify(e)).not.toMatch(/<NFSe|<infNFSe/);
  });
  it("evento de captureRequestError: só cabeçalhos permitidos; sem IP, geo, cookies nem query_string", () => {
    const e = filtrarEventoSentry({
      request: {
        url: "https://danfy.com.br/pt/app?q=12345678000190#x",
        method: "GET",
        query_string: "q=12345678000190",
        headers: {
          "user-agent": "ua",
          "accept-language": "pt",
          "content-type": "text/html",
          "content-length": "3",
          "x-forwarded-for": "1.2.3.4",
          "x-real-ip": "1.2.3.4",
          "x-vercel-forwarded-for": "1.2.3.4",
          "x-vercel-ip-city": "Sao Paulo",
          forwarded: "for=1.2.3.4",
          "cf-connecting-ip": "1.2.3.4",
          "set-cookie": "a=b",
          "x-middleware-request-cookie": "sb=1",
        },
      },
    });
    expect(Object.keys(e.request!.headers!).sort()).toEqual(["accept-language", "content-length", "content-type", "user-agent"]);
    expect(e.request).not.toHaveProperty("query_string");
    expect(e.request!.url).toBe("https://danfy.com.br/pt/app");
    expect(JSON.stringify(e)).not.toContain("1.2.3.4");
  });

  it.each(["<?xml version=\"1.0\"?>", "<ns2:NFSe>", "<ns:infNFSe", "x:evento", "<NFSE>", "<EVENTO"])(
    "marcadores ampliados: %s",
    (marca) => {
      const e = filtrarEventoSentry({ extra: { a: `a ${marca} b`, ok: "ok" } });
      expect(e.extra).toEqual({ ok: "ok" });
    },
  );

  it("além da profundidade máxima descarta o valor (fail closed)", () => {
    let fundo: unknown = "<NFSe>";
    for (let i = 0; i < 12; i++) fundo = { n: fundo };
    let fundo2: unknown = "texto-limpo";
    for (let i = 0; i < 12; i++) fundo2 = { n: fundo2 };
    const e = filtrarEventoSentry({ extra: { a: fundo, b: fundo2 } });
    expect(JSON.stringify(e)).not.toContain("NFSe");
    expect(JSON.stringify(e)).not.toContain("texto-limpo");
  });

  it("limpa contexts e tags", () => {
    const e = filtrarEventoSentry({ contexts: { c: { xml: "<NFSe>", ok: 1 } }, tags: { t: "%PDF-1.4", u: "ok" } });
    expect(e.contexts).toEqual({ c: { ok: 1 } });
    expect(e.tags).toEqual({ u: "ok" });
  });

  it("breadcrumbs: tira consulta e fragmento de data.url/from/to e de message-URL", () => {
    const e = filtrarEventoSentry({
      breadcrumbs: [
        { category: "fetch", data: { url: "https://x.com/api?q=123#a", method: "GET" } },
        { category: "navigation", data: { from: "/pt/app?q=1", to: "/pt/app?q=2#x" } },
        { category: "console", message: "https://x.com/pt/app?q=12345678000190" },
        { category: "console", message: "texto com ? interrogação" },
      ],
    });
    expect(e.breadcrumbs![0]!.data).toEqual({ url: "https://x.com/api", method: "GET" });
    expect(e.breadcrumbs![1]!.data).toEqual({ from: "/pt/app", to: "/pt/app" });
    expect(e.breadcrumbs![2]!.message).toBe("https://x.com/pt/app");
    expect(e.breadcrumbs![3]!.message).toBe("texto com ? interrogação");
  });
});
