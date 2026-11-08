// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import pt from "../../messages/pt.json";
import { Dropzone } from "../../src/ui/public/Dropzone";

const MAX = 1000;

function montar(onArquivo = vi.fn(), extra: { desabilitado?: boolean } = {}) {
  render(
    <NextIntlClientProvider locale="pt" messages={pt}>
      <Dropzone onArquivo={onArquivo} maxBytes={MAX} rotulo="Arraste o XML" dica="até 1 MB" {...extra} />
    </NextIntlClientProvider>,
  );
  return onArquivo;
}

function soltar(arquivos: File[]) {
  const alvo = screen.getByRole("button");
  const evento = createEvent.drop(alvo);
  Object.defineProperty(evento, "dataTransfer", { value: { files: arquivos, types: ["Files"] } });
  fireEvent(alvo, evento);
}

const xml = (nome: string, tamanho = 10, type = "") =>
  new File(["x".repeat(tamanho)], nome, { type });

describe("Dropzone", () => {
  afterEach(cleanup);

  it("aceita nota.XML (extensão maiúscula)", () => {
    const on = montar();
    soltar([xml("nota.XML")]);
    expect(on).toHaveBeenCalledTimes(1);
    expect(on.mock.calls[0]![0].name).toBe("nota.XML");
  });

  it("aceita pelo type application/xml mesmo sem extensão", () => {
    const on = montar();
    soltar([xml("nota", 10, "application/xml")]);
    expect(on).toHaveBeenCalledTimes(1);
  });

  it("rejeita a.pdf e mostra erro", () => {
    const on = montar();
    soltar([xml("a.pdf", 10, "application/pdf")]);
    expect(on).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe(pt.Dropzone.erroTipo);
  });

  it("com dois .xml usa só o primeiro", () => {
    const on = montar();
    soltar([xml("um.xml"), xml("dois.xml")]);
    expect(on).toHaveBeenCalledTimes(1);
    expect(on.mock.calls[0]![0].name).toBe("um.xml");
  });

  it("com xml junto de outro arquivo, usa só o primeiro", () => {
    const on = montar();
    soltar([xml("a.pdf"), xml("b.xml")]);
    expect(on).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("rejeita arquivo de maxBytes + 1 e aceita maxBytes", () => {
    const on = montar();
    soltar([xml("grande.xml", MAX + 1)]);
    expect(on).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("1000 B");
    soltar([xml("ok.xml", MAX)]);
    expect(on).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("Enter e Espaço com foco acionam o seletor de arquivos", async () => {
    montar();
    const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
    const clique = vi.spyOn(input, "click");
    const botao = screen.getByRole("button");
    botao.focus();
    const user = userEvent.setup();
    await user.keyboard("{Enter}");
    expect(clique).toHaveBeenCalledTimes(1);
    await user.keyboard(" ");
    expect(clique).toHaveBeenCalledTimes(2);
    expect(botao.getAttribute("aria-describedby")).toBeTruthy();
  });

  it("seleção pelo input chama onArquivo", async () => {
    const on = montar();
    const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
    await userEvent.setup().upload(input, xml("sel.xml"));
    expect(on).toHaveBeenCalledTimes(1);
  });

  it("desabilitado não aceita arquivo", () => {
    const on = montar(vi.fn(), { desabilitado: true });
    soltar([xml("a.xml")]);
    expect(on).not.toHaveBeenCalled();
    expect(screen.getByRole("button").getAttribute("aria-disabled")).toBe("true");
  });
});
