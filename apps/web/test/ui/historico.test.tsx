// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import pt from "../../messages/pt.json";
import en from "../../messages/en.json";

const refresh = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/pt/app",
  useParams: () => ({ locale: "pt" }),
  useRouter: () => ({ push: vi.fn(), replace, refresh, prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("../../src/ui/public/PdfPreview", () => ({
  PdfPreview: ({ titulo, fonte }: { titulo: string; fonte: unknown }) => (
    <div data-testid="preview" data-fonte={String(fonte)}>
      {titulo}
    </div>
  ),
}));
vi.mock("../../src/i18n/navigation", () => ({
  Link: ({ href, children, ...r }: { href: unknown; children: ReactNode }) => {
    const h = href as string | { pathname: string; params?: Record<string, string>; query?: Record<string, string> };
    const destino =
      typeof h === "string"
        ? h
        : h.pathname.replace(/\[(\w+)\]/g, (_, k: string) => h.params?.[k] ?? "") +
          (h.query ? `?${new URLSearchParams(h.query).toString()}` : "");
    return (
      <a href={destino} {...r}>
        {children}
      </a>
    );
  },
  usePathname: () => "/app",
  useRouter: () => ({ push: vi.fn(), replace, refresh, prefetch: vi.fn() }),
}));

import { Historico } from "../../src/app/[locale]/(app)/app/_historico/Historico";
import type { DetalheRender, LinhaHistorico } from "../../src/server/renders/queries";

const ID1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const ID2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
const NOVO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";

const linha = (id: string, numero: string, extra: Partial<LinhaHistorico> = {}): LinhaHistorico => ({
  id,
  criadoEm: new Date("2026-11-08T15:00:00Z"),
  numero,
  tomadorNome: "Tomador Exemplo",
  valorLiquidoCentavos: 125000,
  canal: "web",
  status: "sucesso",
  codigoErro: null,
  situacao: "normal",
  ...extra,
});

const detalhe = (l: LinhaHistorico): DetalheRender => ({
  ...l,
  chave: "35503080000000012",
  competencia: "2026-11",
  prestadorDoc: "12345678000190",
  prestadorNome: "Prestador Exemplo Ltda",
  tomadorDoc: null,
  tpAmb: 1,
  requestId: "req-detalhe-1",
  expiraEm: new Date("2027-02-06T15:00:00Z"),
  temPdf: l.status === "sucesso",
});

const carregarDetalhe = vi.fn(async (id: string) => {
  const l = [linha(ID1, "1234"), linha(ID2, "5678", { status: "erro", codigoErro: "XML_MALFORMADO" }), linha(NOVO, "9001")].find(
    (x) => x.id === id,
  );
  return l ? detalhe(l) : null;
});

function montar(props: Partial<React.ComponentProps<typeof Historico>> = {}, locale: "pt" | "en" = "pt") {
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === "pt" ? pt : en} timeZone="America/Sao_Paulo">
      <Historico
        itens={[linha(ID1, "1234"), linha(ID2, "5678", { status: "erro", codigoErro: "XML_MALFORMADO" })]}
        proximoCursor={null}
        filtros={{ periodo: "30d" }}
        canhotoPadrao={false}
        maxBytes={1_048_576}
        uso={{ usado: 12, limite: 100 }}
        carregarDetalhe={carregarDetalhe}
        {...props}
      />
    </NextIntlClientProvider>,
  );
}

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
function ok() {
  return new Response(PDF, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "X-Danfy-Render-Id": NOVO,
      "X-Danfy-Numero": "9001",
      "X-Danfy-Prestador": encodeURIComponent("Prestador Exemplo Ltda"),
      "X-Danfy-Valor-Centavos": "5000",
      "X-Danfy-Situacao": "normal",
      "X-Danfy-Tp-Amb": "1",
      "X-Danfy-Quota-Limit": "100",
      "X-Danfy-Quota-Remaining": "87",
    },
  });
}

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  // jsdom não implementa scrollBy (a tabela UI5 rola o foco para a vista).
  Element.prototype.scrollBy = vi.fn();
});
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  carregarDetalhe.mockClear();
  refresh.mockReset();
  replace.mockReset();
  vi.unstubAllGlobals();
});

describe("Histórico", () => {
  it("lista as gerações e mostra o uso do mês com o link 'Preciso de mais'", async () => {
    const onPrecisoDeMais = vi.fn();
    montar({ onPrecisoDeMais });
    expect(await screen.findByRole("button", { name: "Abrir geração 1234" })).toBeInTheDocument();
    expect(screen.getByText("12 de 100 gerações")).toBeInTheDocument();
    const barra = screen.getByRole("progressbar", { name: pt.Historico.uso.barra });
    expect(barra).toHaveAttribute("aria-valuenow", "12");
    expect(barra).toHaveAttribute("aria-valuemax", "100");
    await userEvent.click(screen.getByRole("button", { name: "Preciso de mais" }));
    expect(onPrecisoDeMais).toHaveBeenCalledTimes(1);
  });

  it("clicar numa linha abre o painel com o número e a prévia via /api/web/pdf/[id]", async () => {
    montar();
    await userEvent.click(await screen.findByRole("button", { name: "Abrir geração 1234" }));
    const painel = await screen.findByRole("complementary", { name: pt.Historico.painel.rotulo });
    expect(within(painel).getByRole("heading", { name: "NFS-e nº 1234" })).toBeInTheDocument();
    // O painel só aparece no navegador se estiver dentro de um elemento com slot="midColumn" (filho direto do FCL).
    expect(painel.closest('[slot="midColumn"]')?.parentElement?.tagName.toLowerCase()).toBe("ui5-flexible-column-layout");
    expect(carregarDetalhe).toHaveBeenCalledWith(ID1);
    expect(await within(painel).findByText("Prestador Exemplo Ltda")).toBeInTheDocument();
    expect(within(painel).getByText("35503080000000012")).toBeInTheDocument();
    expect(within(painel).getByText("ID da requisição: req-detalhe-1")).toBeInTheDocument();
    expect(within(painel).getByText(/Assinatura válida/)).toBeInTheDocument();
    expect(within(painel).getByTestId("preview")).toHaveAttribute("data-fonte", `/api/web/pdf/${ID1}`);
    const baixar = within(painel).getByRole("link", { name: /Baixar PDF/ });
    expect(baixar).toHaveAttribute("href", `/api/web/pdf/${ID1}`);
    // O PDF abre em outra aba (o visualizador do navegador permite salvar); a área logada fica onde estava.
    expect(baixar).toHaveAttribute("target", "_blank");
    expect(within(painel).getByRole("link", { name: pt.Historico.painel.expandir })).toHaveAttribute(
      "href",
      `/app/geracoes/${ID1}`,
    );
    await userEvent.click(within(painel).getByRole("button", { name: pt.Historico.painel.fechar }));
    expect(screen.queryByRole("complementary")).toBeNull();
  });

  it("geração com erro mostra código e dica no painel, sem prévia", async () => {
    montar();
    await userEvent.click(await screen.findByRole("button", { name: "Abrir geração 5678" }));
    const painel = await screen.findByRole("complementary", { name: pt.Historico.painel.rotulo });
    expect(await within(painel).findByText(pt.erros.XML_MALFORMADO.dica)).toBeInTheDocument();
    expect(within(painel).getAllByText("XML_MALFORMADO").length).toBeGreaterThan(0);
    expect(within(painel).getByText("ID da requisição: req-detalhe-1")).toBeInTheDocument();
    expect(within(painel).queryByTestId("preview")).toBeNull();
  });

  it("gerar pela área de envio insere a linha no topo, abre o painel e atualiza o uso", async () => {
    fetchMock.mockResolvedValue(ok());
    montar();
    await screen.findByRole("button", { name: "Abrir geração 1234" });
    const input = document.querySelectorAll<HTMLInputElement>('input[type="file"]')[0]!;
    await userEvent.upload(input, new File(["<a/>"], "nota.xml", { type: "text/xml" }), { applyAccept: false });
    await userEvent.click(screen.getByRole("button", { name: "Gerar DANFSe" }));

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/web/danfse");
    expect((init.body as FormData).get("cf-turnstile-response")).toBeNull();
    expect((init.body as FormData).get("canhoto")).toBeNull();

    const painel = await screen.findByRole("complementary", { name: pt.Historico.painel.rotulo });
    expect(within(painel).getByRole("heading", { name: "NFS-e nº 9001" })).toBeInTheDocument();
    const linhas = Array.from(document.querySelectorAll("ui5-table-row"));
    expect(linhas).toHaveLength(3);
    expect(linhas[0]!.textContent).toContain("9001");
    expect(screen.getByText("13 de 100 gerações")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it("o canhoto vem marcado quando a organização usa canhoto por padrão", async () => {
    fetchMock.mockResolvedValue(ok());
    montar({ canhotoPadrao: true });
    expect(await screen.findByLabelText("Canhoto")).toBeChecked();
    const input = document.querySelectorAll<HTMLInputElement>('input[type="file"]')[0]!;
    await userEvent.upload(input, new File(["<a/>"], "nota.xml", { type: "text/xml" }), { applyAccept: false });
    await userEvent.click(screen.getByRole("button", { name: "Gerar DANFSe" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect((fetchMock.mock.calls[0]![1].body as FormData).get("canhoto")).toBe("true");
  });

  it("erro do servidor aparece com código, dica e ID da requisição; limite oferece 'Preciso de mais'", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ codigo: "LIMITE_EXCEDIDO", mensagem: "Limite mensal atingido.", detalhes: {} }), {
        status: 429,
        headers: { "Content-Type": "application/json", "X-Request-Id": "req-abc" },
      }),
    );
    const onPrecisoDeMais = vi.fn();
    montar({ onPrecisoDeMais });
    const input = document.querySelectorAll<HTMLInputElement>('input[type="file"]')[0]!;
    await userEvent.upload(input, new File(["<a/>"], "nota.XML", { type: "text/xml" }), { applyAccept: false });
    await userEvent.click(screen.getByRole("button", { name: "Gerar DANFSe" }));
    const alerta = await screen.findByText("LIMITE_EXCEDIDO").then((el) => el.closest<HTMLElement>("[role=alert]")!);
    expect(within(alerta).getByText("LIMITE_EXCEDIDO")).toBeInTheDocument();
    expect(within(alerta).getByText("Limite mensal atingido.")).toBeInTheDocument();
    expect(within(alerta).getByText("ID da requisição: req-abc")).toBeInTheDocument();
    await userEvent.click(within(alerta).getByRole("button", { name: "Preciso de mais" }));
    expect(onPrecisoDeMais).toHaveBeenCalled();
  });

  it("lista vazia mostra o estado vazio com os três passos", async () => {
    montar({ itens: [] });
    expect(await screen.findByText(pt.Historico.vazio.titulo)).toBeInTheDocument();
    expect(screen.getByText(pt.Historico.vazio.p1)).toBeInTheDocument();
    expect(screen.getByText(pt.Historico.vazio.p2)).toBeInTheDocument();
    expect(screen.getByText(pt.Historico.vazio.p3)).toBeInTheDocument();
    expect(document.querySelectorAll("ui5-table-row")).toHaveLength(0);
  });

  it("com filtros ativos e sem resultado mostra a mensagem de filtro, não o estado vazio", async () => {
    montar({ itens: [], filtros: { periodo: "30d", status: "erro" } });
    expect(await screen.findByText(pt.Historico.tabela.semResultado)).toBeInTheDocument();
    expect(screen.queryByText(pt.Historico.vazio.titulo)).toBeNull();
  });

  it("'Carregar mais' aponta para o cursor mantendo os filtros", async () => {
    montar({ proximoCursor: "CUR", filtros: { periodo: "7d", status: "erro", q: "123" } });
    const link = await screen.findByRole("link", { name: pt.Historico.tabela.carregarMais });
    const href = link.getAttribute("href")!;
    expect(href).toContain("cursor=CUR");
    expect(href).toContain("periodo=7d");
    expect(href).toContain("status=erro");
    expect(href).toContain("q=123");
  });

  it("valores e datas seguem o idioma (en)", async () => {
    montar({}, "en");
    expect(await screen.findByRole("button", { name: "Open generation 1234" })).toBeInTheDocument();
    expect(screen.getAllByText(/R\$\s?1,250\.00/).length).toBeGreaterThan(0);
  });

  it("após falha do servidor, recarrega a lista para a linha de erro gravada aparecer", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ codigo: "XML_MALFORMADO", mensagem: "x", detalhes: {} }), {
        status: 422,
        headers: { "Content-Type": "application/json" },
      }),
    );
    montar();
    const input = document.querySelectorAll<HTMLInputElement>('input[type="file"]')[0]!;
    await userEvent.upload(input, new File(["<a/>"], "nota.xml", { type: "text/xml" }), { applyAccept: false });
    await userEvent.click(screen.getByRole("button", { name: "Gerar DANFSe" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  describe("período personalizado", () => {
    const disparar = (el: Element, detail: object) =>
      act(() => {
        el.dispatchEvent(new CustomEvent("change", { detail, bubbles: true }));
      });

    it("'Personalizado' mostra De/Até e só aplica na URL um intervalo válido", async () => {
      montar();
      await screen.findByRole("button", { name: "Abrir geração 1234" });
      expect(document.querySelectorAll("ui5-date-picker")).toHaveLength(0);
      disparar(document.querySelectorAll("ui5-select")[0]!, { selectedOption: { value: "custom" } });
      await waitFor(() => expect(document.querySelectorAll("ui5-date-picker")).toHaveLength(2));
      const [de, ate] = Array.from(document.querySelectorAll("ui5-date-picker"));

      disparar(de!, { value: "2026-01-10", valid: true });
      expect(replace).not.toHaveBeenCalled(); // falta o fim

      disparar(ate!, { value: "2026-01-05", valid: true }); // invertido
      expect(replace).not.toHaveBeenCalled();
      expect(await screen.findByText(pt.Historico.filtros.intervaloInvalido)).toBeInTheDocument();

      disparar(ate!, { value: "2026-01-31", valid: true });
      await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
      expect(replace.mock.calls[0]![0].query).toEqual({ de: "2026-01-10", ate: "2026-01-31" });
    });

    it("intervalo acima de 366 dias não é aplicado", async () => {
      montar({ filtros: { periodo: { de: "2026-01-01", ate: "2026-01-31" } } });
      await waitFor(() => expect(document.querySelectorAll("ui5-date-picker")).toHaveLength(2));
      disparar(document.querySelectorAll("ui5-date-picker")[0]!, { value: "2024-01-01", valid: true });
      expect(replace).not.toHaveBeenCalled();
      expect(await screen.findByText(pt.Historico.filtros.intervaloInvalido)).toBeInTheDocument();
    });
  });
});
