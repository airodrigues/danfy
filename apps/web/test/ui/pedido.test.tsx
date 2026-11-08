// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import pt from "../../messages/pt.json";
import { DialogoPedido } from "../../src/app/[locale]/(app)/app/_historico/DialogoPedido";
import { validarPedido } from "../../src/app/[locale]/(app)/app/_historico/pedido-validacao";
import { UsoDoMes } from "../../src/app/[locale]/(app)/app/_historico/UsoDoMes";

const rastrear = vi.hoisted(() => vi.fn());
vi.mock("../../src/ui/analytics", () => ({ rastrear }));

afterEach(() => {
  cleanup();
  rastrear.mockReset();
});

const envolver = (n: React.ReactNode) => (
  <NextIntlClientProvider locale="pt" messages={pt} timeZone="America/Sao_Paulo">
    {n}
  </NextIntlClientProvider>
);

describe("validarPedido", () => {
  it("aceita o caso válido e aponta os campos inválidos", () => {
    expect(validarPedido({ volume: "500", telefone: "+55 (11) 9999-0000", mensagem: "" })).toEqual([]);
    expect(validarPedido({ volume: "", telefone: "", mensagem: "" })).toEqual(["volume"]);
    expect(validarPedido({ volume: "0", telefone: "", mensagem: "" })).toEqual(["volume"]);
    expect(validarPedido({ volume: "1.5", telefone: "", mensagem: "" })).toEqual(["volume"]);
    expect(validarPedido({ volume: "10000001", telefone: "", mensagem: "" })).toEqual(["volume"]);
    expect(validarPedido({ volume: "5", telefone: "abc", mensagem: "m".repeat(1001) })).toEqual(["telefone", "mensagem"]);
  });
});

describe("UsoDoMes", () => {
  it("com pedido aberto mostra o aviso em vez do link", () => {
    render(envolver(<UsoDoMes usado={1} limite={100} pedidoRotulo="Pedido enviado em 08/11" onPrecisoDeMais={vi.fn()} />));
    expect(screen.getByText("Pedido enviado em 08/11")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preciso de mais" })).toBeNull();
  });
});

describe("DialogoPedido", () => {
  function campo(rotulo: string) {
    return document.querySelector(`[accessible-name="${rotulo}"], [accessibleName="${rotulo}"]`) as HTMLElement;
  }

  it("não envia com volume inválido e mostra o erro", async () => {
    const enviar = vi.fn();
    render(envolver(<DialogoPedido aberto onFechar={vi.fn()} onEnviado={vi.fn()} enviar={enviar} />));
    fireEvent.click(await screen.findByText(pt.Historico.pedido.enviar));
    expect(await screen.findByText(pt.Historico.pedido.erroVolume)).toBeInTheDocument();
    expect(enviar).not.toHaveBeenCalled();
  });

  it("envia o pedido válido, rastreia o evento e confirma", async () => {
    const enviar = vi.fn(async () => ({ ok: true as const }));
    const onEnviado = vi.fn();
    render(envolver(<DialogoPedido aberto onFechar={vi.fn()} onEnviado={onEnviado} enviar={enviar} />));
    const volume = campo(pt.Historico.pedido.volume);
    expect(volume).toBeTruthy();
    (volume as unknown as { value: string }).value = "500";
    fireEvent.input(volume);
    fireEvent.click(await screen.findByText(pt.Historico.pedido.enviar));
    await waitFor(() => expect(enviar).toHaveBeenCalledWith({ volume: 500, uso: "api" }));
    expect(rastrear).toHaveBeenCalledWith("pedido_limite");
    expect(onEnviado).toHaveBeenCalled();
    expect(await screen.findByText(pt.Historico.pedido.enviado)).toBeInTheDocument();
  });
});
