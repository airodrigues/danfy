// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import pt from "../../messages/pt.json";
import { Organizacoes } from "../../src/app/[locale]/(admin)/admin/organizacoes/Organizacoes";
import { Pedidos, sugerirLimite, type PedidoLinha } from "../../src/app/[locale]/(admin)/admin/pedidos/Pedidos";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/pt/admin/pedidos",
  useParams: () => ({ locale: "pt" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

afterEach(cleanup);

const com = (el: React.ReactNode) =>
  render(
    <NextIntlClientProvider locale="pt" messages={pt}>
      {el}
    </NextIntlClientProvider>,
  );

const pedido: PedidoLinha = {
  id: "p1",
  orgId: "o1",
  orgNome: "Alfa",
  volumeMensalEstimado: 250,
  uso: "api",
  usado: 90,
  limiteEfetivo: 100,
  email: "maria@empresa.com",
  telefone: null,
  mensagem: null,
  status: "aberto",
  limiteAplicado: null,
  motivoRecusa: null,
  criadoEm: "2026-11-08T15:00:00.000Z",
};

function campo(rotulo: string) {
  return document.querySelector(`[accessible-name="${rotulo}"]`) as unknown as { value: string };
}

describe("sugerirLimite", () => {
  it("arredonda para cima até a próxima centena", () => {
    expect(sugerirLimite(250)).toBe(300);
    expect(sugerirLimite(300)).toBe(300);
    expect(sugerirLimite(1)).toBe(100);
  });
});

describe("Pedidos", () => {
  it("Atender sugere o volume arredondado e envia o limite editado", async () => {
    const atender = vi.fn(async () => ({ ok: true as const }));
    com(<Pedidos locale="pt" status="aberto" pedidos={[pedido]} atender={atender} recusar={vi.fn()} />);
    fireEvent.click(screen.getByText(pt.Admin.pedidos.atender));
    const rotulo = pt.Admin.pedidos.novoLimite.replace("{volume}", "250");
    await waitFor(() => expect(campo(rotulo)).not.toBeNull());
    expect(campo(rotulo).value).toBe("300");
    campo(rotulo).value = "500";
    fireEvent.input(campo(rotulo) as unknown as HTMLElement);
    fireEvent.click(screen.getByText(pt.Admin.pedidos.confirmar));
    await waitFor(() => expect(atender).toHaveBeenCalledWith("p1", 500));
    expect(await screen.findByText(pt.Admin.pedidos.atendidoOk)).toBeInTheDocument();
  });

  it("pedido recusado mostra o motivo", () => {
    com(
      <Pedidos
        locale="pt"
        status="recusado"
        pedidos={[{ ...pedido, status: "recusado", motivoRecusa: "fora do escopo" }]}
        atender={vi.fn()}
        recusar={vi.fn()}
      />,
    );
    expect(screen.getByText("Motivo: fora do escopo")).toBeInTheDocument();
  });

  it("Recusar aceita motivo vazio", async () => {
    const recusar = vi.fn(async () => ({ ok: true as const }));
    com(<Pedidos locale="pt" status="aberto" pedidos={[pedido]} atender={vi.fn()} recusar={recusar} />);
    fireEvent.click(screen.getByText(pt.Admin.pedidos.recusar));
    fireEvent.click(await screen.findByText(pt.Admin.pedidos.confirmar));
    await waitFor(() => expect(recusar).toHaveBeenCalledWith("p1", undefined));
  });
});

describe("Organizacoes", () => {
  const org = { id: "o1", nome: "Alfa", slug: "alfa", emailDono: "m@e.com", usado: 3, limiteEfetivo: 900, override: 900 };

  it("remover limite especial pede confirmação e envia null", async () => {
    const salvar = vi.fn(async () => ({ ok: true as const }));
    com(<Organizacoes q="" orgs={[org]} salvar={salvar} />);
    fireEvent.click(screen.getByText(pt.Admin.organizacoes.removerLimite));
    expect(salvar).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByText(pt.Admin.organizacoes.confirmar));
    await waitFor(() => expect(salvar).toHaveBeenCalledWith("o1", null));
    expect(await screen.findByText(pt.Admin.organizacoes.limiteRemovido)).toBeInTheDocument();
  });

  it("valor fora da faixa não chama a ação", async () => {
    const salvar = vi.fn(async () => ({ ok: true as const }));
    com(<Organizacoes q="" orgs={[{ ...org, override: null, limiteEfetivo: 100 }]} salvar={salvar} />);
    fireEvent.click(screen.getByText(pt.Admin.organizacoes.limiteEspecial));
    await waitFor(() => expect(campo(pt.Admin.organizacoes.novoLimite)).not.toBeNull());
    campo(pt.Admin.organizacoes.novoLimite).value = "2000000";
    fireEvent.input(campo(pt.Admin.organizacoes.novoLimite) as unknown as HTMLElement);
    fireEvent.click(screen.getByText(pt.Admin.organizacoes.confirmar));
    expect(await screen.findByText(pt.Admin.organizacoes.erroFaixa)).toBeInTheDocument();
    expect(salvar).not.toHaveBeenCalled();
  });
});
