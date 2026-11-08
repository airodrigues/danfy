// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import pt from "../../messages/pt.json";

vi.mock("../../src/ui/analytics", () => ({ rastrear: vi.fn() }));
vi.mock("../../src/ui/public/PdfPreview", () => ({
  PdfPreview: ({ titulo }: { titulo: string }) => <div data-testid="preview">{titulo}</div>,
}));
vi.mock("../../src/ui/public/Turnstile", () => ({
  Turnstile: ({ ref }: { ref?: { current: unknown } }) => {
    if (ref) ref.current = { obterToken: async () => "tok-123" };
    return <span data-testid="turnstile" />;
  },
}));
vi.mock("../../src/i18n/navigation", () => ({
  Link: ({ href, children, ...r }: { href: unknown; children: ReactNode }) => (
    <a href={typeof href === "string" ? href : "#"} {...r}>
      {children}
    </a>
  ),
}));

import { Conversor } from "../../src/app/[locale]/(public)/_home/Conversor";
import { rastrear } from "../../src/ui/analytics";

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46]);

function montar(props: Partial<{ siteKey: string; onResultado: (b: boolean) => void }> = {}) {
  return render(
    <NextIntlClientProvider locale="pt" messages={pt}>
      <Conversor maxBytes={1_048_576} {...props} />
    </NextIntlClientProvider>,
  );
}

function ok() {
  return new Response(PDF, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "X-Danfy-Numero": "1234",
      "X-Danfy-Prestador": encodeURIComponent("Prestador Exemplo Ltda"),
      "X-Danfy-Valor-Centavos": "125000",
      "X-Danfy-Situacao": "normal",
      "X-Danfy-Tp-Amb": "1",
      "X-Danfy-Quota-Limit": "10",
      "X-Danfy-Quota-Remaining": "6",
    },
  });
}

function erro(status: number, codigo: string, mensagem: string, detalhes = {}) {
  return new Response(JSON.stringify({ codigo, mensagem, detalhes }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function escolherNota(nome = "nota.xml") {
  const input = document.querySelectorAll<HTMLInputElement>('input[type="file"]')[0]!;
  await userEvent.upload(input, new File(["<a/>"], nome, { type: "text/xml" }), { applyAccept: false });
}

describe("Conversor", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    cleanup();
    fetchMock.mockReset();
    vi.mocked(rastrear).mockReset();
    vi.unstubAllGlobals();
  });

  it("envia, desabilita o botão, mostra o resultado e volta ao inicial", async () => {
    let liberar!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (liberar = r)));
    const onResultado = vi.fn();
    montar({ siteKey: "k", onResultado });
    expect(screen.queryByText(/gerações hoje/)).toBeNull();
    await escolherNota();
    await userEvent.click(screen.getByRole("button", { name: "Gerar DANFSe" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Gerando/ })).toBeDisabled());

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/web/danfse");
    expect(init.method).toBe("POST");
    expect(init.headers["x-danfy-locale"]).toBe("pt");
    expect((init.body as FormData).get("cf-turnstile-response")).toBe("tok-123");
    expect((init.body as FormData).get("canhoto")).toBeNull();

    liberar(ok());
    expect(await screen.findByText("NFS-e nº 1234")).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*1\.250,00/)).toBeInTheDocument();
    expect(screen.getByText("Prestador Exemplo Ltda")).toBeInTheDocument();
    expect(screen.getByText(/Assinatura válida/)).toBeInTheDocument();
    expect(screen.getByText("4 de 10 gerações hoje")).toBeInTheDocument();
    const baixar = await screen.findByRole("link", { name: /Baixar PDF/ });
    await waitFor(() => expect(baixar).toHaveAttribute("download", "DANFSe-1234.pdf"));
    expect(rastrear).toHaveBeenCalledWith("pdf_gerado", { canal: "anonimo" });
    expect(onResultado).toHaveBeenLastCalledWith(true);

    await userEvent.click(screen.getByRole("button", { name: "Gerar outro" }));
    expect(screen.getByRole("button", { name: "Gerar DANFSe" })).toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:x");
    expect(onResultado).toHaveBeenLastCalledWith(false);
  });

  it("DPS mostra a dica específica", async () => {
    fetchMock.mockResolvedValue(
      erro(422, "TIPO_NAO_SUPORTADO", "Este arquivo é uma DPS; envie o XML da NFS-e autorizada.", {
        motivo: "DPS",
      }),
    );
    montar();
    await escolherNota("NOTA.XML");
    await userEvent.click(screen.getByRole("button", { name: "Gerar DANFSe" }));
    expect(await screen.findByText("TIPO_NAO_SUPORTADO")).toBeInTheDocument();
    expect(screen.getByText("Este arquivo é uma DPS; envie o XML da NFS-e autorizada.")).toBeInTheDocument();
    expect(screen.getByText(pt.erros.TIPO_NAO_SUPORTADO_DPS.dica)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gerar DANFSe" })).toBeEnabled();
  });

  it("com evento selecionado o campo Situação some", async () => {
    montar();
    expect(screen.getByLabelText("Situação")).toBeInTheDocument();
    const input = document.querySelectorAll<HTMLInputElement>('input[type="file"]')[1]!;
    await userEvent.upload(input, new File(["<e/>"], "evento.xml", { type: "text/xml" }), {
      applyAccept: false,
    });
    expect(screen.queryByLabelText("Situação")).toBeNull();
  });

  it("429 mostra a mensagem e o convite para criar conta", async () => {
    fetchMock.mockResolvedValue(
      erro(429, "LIMITE_EXCEDIDO", "Limite de requisições excedido; tente novamente mais tarde."),
    );
    montar();
    await escolherNota();
    await userEvent.click(screen.getByRole("button", { name: "Gerar DANFSe" }));
    expect(await screen.findByText(/Limite de requisições excedido/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Criar conta grátis/ })).toBeInTheDocument();
  });

  it("413 sem corpo JSON vira ARQUIVO_GRANDE", async () => {
    fetchMock.mockResolvedValue(new Response("Payload Too Large", { status: 413 }));
    montar();
    await escolherNota();
    await userEvent.click(screen.getByRole("button", { name: "Gerar DANFSe" }));
    expect(await screen.findByText("ARQUIVO_GRANDE")).toBeInTheDocument();
    expect(screen.getByText(pt.erros.ARQUIVO_GRANDE.dica)).toBeInTheDocument();
  });

  it("falha de rede vira erro tipado sem quebrar a tela", async () => {
    fetchMock.mockRejectedValue(new TypeError("fail"));
    montar();
    await escolherNota();
    await userEvent.click(screen.getByRole("button", { name: "Gerar DANFSe" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(pt.erros.REDE.dica);
  });
});
