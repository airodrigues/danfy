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
});
