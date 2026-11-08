// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import pt from "../../messages/pt.json";
import { Chaves, type ItemChave } from "../../src/app/[locale]/(app)/app/chaves/Chaves";

const rastrear = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
vi.mock("../../src/ui/analytics", () => ({ rastrear }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh }),
}));

afterEach(() => {
  cleanup();
  rastrear.mockReset();
  refresh.mockReset();
});

const CHAVE = "dfy_live_" + "Ab3".repeat(14) + "Z";
const itens: ItemChave[] = [
  { id: "k1", nome: "Produção", prefixo: "dfy_live_Ab3", criadoEm: "2026-11-01T12:00:00Z", ultimoUsoEm: null, revogadaEm: null },
  { id: "k2", nome: "Antiga", prefixo: "dfy_live_Zz9", criadoEm: "2026-10-01T12:00:00Z", ultimoUsoEm: "2026-10-05T12:00:00Z", revogadaEm: "2026-10-06T12:00:00Z" },
];

function montar(over: Partial<React.ComponentProps<typeof Chaves>> = {}) {
  const criar = vi.fn(async () => ({ ok: true as const, chave: CHAVE }));
  const revogar = vi.fn(async () => ({ ok: true as const }));
  render(
    <NextIntlClientProvider locale="pt" messages={pt} timeZone="America/Sao_Paulo">
      <Chaves itens={itens} locale="pt" criar={criar} revogar={revogar} {...over} />
    </NextIntlClientProvider>,
  );
  return { criar, revogar };
}

async function findDialogo() {
  await waitFor(() => expect(document.querySelector("ui5-dialog")).not.toBeNull());
  return document.querySelector("ui5-dialog") as HTMLElement;
}

function campoNome() {
  return document.querySelector(`[accessible-name="${pt.Chaves.nome}"], [accessibleName="${pt.Chaves.nome}"]`) as HTMLElement;
}

describe("Chaves de API", () => {
  it("lista nome, prefixo com reticências, último uso e situação; só chaves ativas têm revogar", async () => {
    montar();
    expect(await screen.findByText("Produção")).toBeInTheDocument();
    expect(screen.getByText("dfy_live_Ab3…")).toBeInTheDocument();
    expect(screen.getByText(pt.Chaves.lista.nunca)).toBeInTheDocument();
    expect(screen.getByText(pt.Chaves.lista.revogada)).toBeInTheDocument();
    expect(screen.getAllByText(pt.Chaves.lista.revogar)).toHaveLength(1);
  });

  it("não cria com nome vazio", async () => {
    const { criar } = montar();
    fireEvent.click(await screen.findByText(pt.Chaves.criar));
    expect(await screen.findByText(pt.Chaves.erroNome)).toBeInTheDocument();
    expect(criar).not.toHaveBeenCalled();
  });

  it("após criar mostra a chave no diálogo; ao fechar ela some de toda a tela", async () => {
    const { criar } = montar();
    const nome = campoNome();
    (nome as unknown as { value: string }).value = "CI";
    fireEvent.input(nome);
    fireEvent.click(await screen.findByText(pt.Chaves.criar));
    await waitFor(() => expect(criar).toHaveBeenCalledWith("CI"));
    expect(await screen.findByText(CHAVE)).toBeInTheDocument();
    expect(screen.getByText(pt.Chaves.dialogo.aviso)).toBeInTheDocument();
    expect(rastrear).toHaveBeenCalledWith("chave_criada");
    expect(refresh).toHaveBeenCalled();

    fireEvent.click(screen.getByText(pt.Chaves.dialogo.fechar));
    await waitFor(() => expect(screen.queryByText(CHAVE)).toBeNull());
    expect(document.body.innerHTML).not.toContain(CHAVE);
    expect(document.body.textContent).not.toContain(CHAVE);
    // O rastreio não leva a chave nem o nome.
    expect(JSON.stringify(rastrear.mock.calls)).not.toContain(CHAVE);
  });

  it("revogar pede confirmação e só então chama a action", async () => {
    const { revogar } = montar();
    fireEvent.click(await screen.findByText(pt.Chaves.lista.revogar));
    const dialogo = await findDialogo();
    expect(dialogo.getAttribute("header-text")).toBe(pt.Chaves.revogar.titulo);
    expect(revogar).not.toHaveBeenCalled();
    fireEvent.click(within(dialogo).getByText(pt.Chaves.revogar.confirmar));
    await waitFor(() => expect(revogar).toHaveBeenCalledWith("k1"));
    await waitFor(() => expect(document.querySelector("ui5-dialog")).toBeNull());
  });

  it("cancelar a confirmação não revoga", async () => {
    const { revogar } = montar();
    fireEvent.click(await screen.findByText(pt.Chaves.lista.revogar));
    fireEvent.click(await screen.findByText(pt.Chaves.revogar.cancelar));
    await waitFor(() => expect(document.querySelector("ui5-dialog")).toBeNull());
    expect(revogar).not.toHaveBeenCalled();
  });
});
