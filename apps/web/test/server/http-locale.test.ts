import { describe, expect, it } from "vitest";
import { negociarLocale } from "../../src/server/http/locale";
import { novoRequestId } from "../../src/server/http/request-id";

describe("negociarLocale", () => {
  it("pt* -> pt, outros -> en, ausente -> padrão", () => {
    expect(negociarLocale("pt-BR,pt;q=0.9")).toBe("pt");
    expect(negociarLocale("en-US")).toBe("en");
    expect(negociarLocale("fr-FR")).toBe("en");
    expect(negociarLocale(null, "en")).toBe("en");
    expect(negociarLocale(null)).toBe("pt");
    expect(negociarLocale("")).toBe("pt");
  });
});

describe("novoRequestId", () => {
  it("req_ + base62 e único", () => {
    const a = novoRequestId();
    expect(a).toMatch(/^req_[0-9A-Za-z]{20,}$/);
    expect(novoRequestId()).not.toBe(a);
  });
});
