// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { REVISAO_JURIDICA_PENDENTE } from "../../src/config/site";
import { carregarLegal } from "../../src/content/legal";
import { CONTATO_PADRAO } from "../../src/server/settings";
import { PaginaLegal } from "../../src/ui/public/PaginaLegal";

afterEach(cleanup);

const SUBPROCESSADORES = ["Vercel", "Supabase", "Cloudflare", "Resend", "Sentry"];

describe("páginas legais", () => {
  for (const [doc, locale] of [
    ["privacidade", "pt"],
    ["privacidade", "en"],
    ["termos", "pt"],
    ["termos", "en"],
  ] as const) {
    it(`${doc}.${locale} carrega, sem marcadores pendentes`, async () => {
      const { titulo, blocos } = await carregarLegal(doc, locale, { retencaoDias: 37, contato: CONTATO_PADRAO });
      expect(titulo.length).toBeGreaterThan(3);
      const texto = JSON.stringify(blocos);
      expect(texto).not.toContain("{{");
      expect(texto).toContain(CONTATO_PADRAO);
    });
  }

  for (const locale of ["pt", "en"] as const) {
    it(`privacidade.${locale} cita os 5 subprocessadores e os dias vindos de settings`, async () => {
      const { blocos } = await carregarLegal("privacidade", locale, { retencaoDias: 37, contato: CONTATO_PADRAO });
      const texto = JSON.stringify(blocos);
      for (const nome of SUBPROCESSADORES) expect(texto).toContain(nome);
      expect(texto).toContain("37");
      expect(texto).not.toContain("90");
      expect(texto).toContain("São Paulo");
      expect(texto).toContain("HMAC");
      expect(texto).toContain("LGPD");
    });
  }

  it("o contato vem do parâmetro, não de uma constante", async () => {
    for (const doc of ["privacidade", "termos"] as const) {
      const { blocos } = await carregarLegal(doc, "pt", { retencaoDias: 90, contato: "fale@exemplo.com" });
      const texto = JSON.stringify(blocos);
      expect(texto).toContain("fale@exemplo.com");
      expect(texto).not.toContain(CONTATO_PADRAO);
      expect(texto).not.toContain("{{");
    }
  });

  it("padrões especiais de substituição ($&, $', $`) no contato ficam literais", async () => {
    const contato = "a$&b$'c$`d@exemplo.com";
    const { blocos } = await carregarLegal("privacidade", "pt", { retencaoDias: 90, contato });
    const texto = JSON.stringify(blocos);
    expect(texto).toContain(JSON.stringify(contato).slice(1, -1));
    expect(texto).not.toContain("{{");
  });

  it("privacidade.pt afirma 'processamos e descartamos'", async () => {
    const { blocos } = await carregarLegal("privacidade", "pt", { retencaoDias: 90, contato: CONTATO_PADRAO });
    expect(JSON.stringify(blocos).toLowerCase()).toContain("processamos e descartamos");
  });

  it("a faixa de rascunho aparece com REVISAO_JURIDICA_PENDENTE", async () => {
    expect(REVISAO_JURIDICA_PENDENTE).toBe(true);
    const { titulo, blocos } = await carregarLegal("termos", "pt", { retencaoDias: 90, contato: CONTATO_PADRAO });
    render(createElement(PaginaLegal, { titulo, blocos, faixa: "Rascunho — pendente de revisão jurídica" }));
    expect(screen.getByRole("note").textContent).toContain("pendente de revisão jurídica");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(titulo);
  });

  it("sem faixa (revisão concluída), ela some", async () => {
    const { titulo, blocos } = await carregarLegal("termos", "en", { retencaoDias: 90, contato: CONTATO_PADRAO });
    render(createElement(PaginaLegal, { titulo, blocos, faixa: null }));
    expect(screen.queryByRole("note")).toBeNull();
  });
});
