import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import pt from "../../messages/pt.json";
import { routing } from "../../src/i18n/routing";

function chaves(obj: unknown, prefixo = ""): string[] {
  if (obj === null || typeof obj !== "object") return [prefixo];
  return Object.entries(obj as Record<string, unknown>)
    .flatMap(([k, v]) => chaves(v, prefixo ? `${prefixo}.${k}` : k))
    .sort();
}

function valores(obj: unknown): unknown[] {
  if (obj !== null && typeof obj === "object") return Object.values(obj).flatMap(valores);
  return [obj];
}

describe("i18n", () => {
  it("pt e en têm exatamente as mesmas chaves", () => {
    expect(chaves(en)).toEqual(chaves(pt));
  });

  it("nenhum valor é vazio", () => {
    for (const msgs of [pt, en]) {
      for (const v of valores(msgs)) {
        expect(typeof v).toBe("string");
        expect((v as string).trim()).not.toBe("");
      }
    }
  });

  it("locales são exatamente pt e en, padrão pt", () => {
    expect(routing.locales).toEqual(["pt", "en"]);
    expect(routing.defaultLocale).toBe("pt");
    expect(routing.localePrefix).toBe("always");
  });

  it("pathnames traduzidos só nas páginas públicas", () => {
    expect(routing.pathnames["/privacidade"]).toEqual({ pt: "/privacidade", en: "/privacy" });
    expect(routing.pathnames["/termos"]).toEqual({ pt: "/termos", en: "/terms" });
    expect(routing.pathnames["/entrar"]).toEqual({ pt: "/entrar", en: "/sign-in" });
    expect(routing.pathnames["/cadastro"]).toEqual({ pt: "/cadastro", en: "/sign-up" });
    expect(routing.pathnames["/recuperar-senha"]).toEqual({
      pt: "/recuperar-senha",
      en: "/reset-password",
    });
    expect(routing.pathnames["/docs/api"]).toBe("/docs/api");
  });
});
