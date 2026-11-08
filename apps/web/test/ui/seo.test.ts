import { describe, expect, it } from "vitest";
import pt from "../../messages/pt.json";
import { montarJsonLd } from "../../src/app/[locale]/(public)/_home/jsonld";
import robots from "../../src/app/robots";
import sitemap from "../../src/app/sitemap";

describe("SEO", () => {
  it("sitemap contém home e páginas traduzidas nos dois idiomas, com hreflang", () => {
    const itens = sitemap();
    const urls = itens.map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/pt"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/en"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/pt/privacidade"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/en/privacy"))).toBe(true);
    const priv = itens.find((e) => e.url.endsWith("/pt/privacidade"))!;
    expect(priv.alternates?.languages?.["en"]).toMatch(/\/en\/privacy$/);
  });

  it("robots bloqueia /api, /*/app e /*/admin e aponta o sitemap", () => {
    const r = robots();
    const regra = Array.isArray(r.rules) ? r.rules[0]! : r.rules;
    const disallow = ([] as string[]).concat(regra.disallow ?? []);
    expect(disallow).toEqual(expect.arrayContaining(["/api", "/*/app", "/*/admin"]));
    expect(r.sitemap).toMatch(/\/sitemap\.xml$/);
  });

  it("JSON-LD tem SoftwareApplication e FAQPage com o mesmo número de perguntas", () => {
    const ld = montarJsonLd({ locale: "pt", siteUrl: "https://x.test", messages: pt });
    expect(ld["@graph"].map((n) => n["@type"])).toEqual(["SoftwareApplication", "FAQPage"]);
    const faq = ld["@graph"][1] as { mainEntity: unknown[] };
    expect(faq.mainEntity).toHaveLength(Object.keys(pt.faq).length);
  });
});
