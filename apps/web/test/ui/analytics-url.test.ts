import { describe, expect, it } from "vitest";
import { limparEventoAnalytics, semConsulta } from "../../src/ui/analytics-url";

describe("analytics-url", () => {
  it("remove consulta e fragmento", () => {
    expect(semConsulta("https://x.com/pt/app?q=12345678000190&p=2#topo")).toBe("https://x.com/pt/app");
    expect(semConsulta("https://x.com/pt#a")).toBe("https://x.com/pt");
    expect(semConsulta("https://x.com/pt")).toBe("https://x.com/pt");
  });
  it("beforeSend mantém o resto do evento", () => {
    expect(limparEventoAnalytics({ type: "pageview", url: "https://x.com/a?q=1" })).toEqual({
      type: "pageview",
      url: "https://x.com/a",
    });
  });
});
