// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import pt from "../../messages/pt.json";
import { Perfil, type PerfilProps } from "../../src/app/[locale]/(app)/app/perfil/Perfil";

afterEach(cleanup);

function montar(over: Partial<PerfilProps> = {}) {
  const excluir = vi.fn(async () => ({ ok: false as const, codigo: "CONFIRMACAO_INVALIDA" as const }));
  render(
    <NextIntlClientProvider locale="pt" messages={pt}>
      <Perfil
        email="ana@exemplo.com"
        inicial={{ nome: "Ana", idioma: "pt" }}
        temaInicial="system"
        podeAlterarSenha
        salvar={vi.fn(async () => ({ ok: true as const }))}
        alterarSenha={vi.fn(async () => ({ ok: true as const }))}
        excluir={excluir}
        {...over}
      />
    </NextIntlClientProvider>,
  );
  return { excluir };
}

describe("Perfil", () => {
  it("alterar senha só aparece para identidades de e-mail", async () => {
    montar({ podeAlterarSenha: false });
    await screen.findByText(pt.Perfil.perigo.titulo);
    expect(screen.queryAllByText(pt.Perfil.senha.titulo)).toHaveLength(0);
    cleanup();
    montar();
    expect((await screen.findAllByText(pt.Perfil.senha.titulo)).length).toBeGreaterThan(0);
  });

  it("excluir conta abre confirmação, envia o e-mail digitado e mostra o erro tipado", async () => {
    const { excluir } = montar();
    fireEvent.click(await screen.findByText(pt.Perfil.perigo.excluir));
    const campo = await waitFor(() => {
      const el = document.querySelector(`ui5-dialog [accessible-name="${pt.Perfil.perigo.campo}"]`);
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    (campo as unknown as { value: string }).value = "errado@exemplo.com";
    fireEvent.input(campo);
    fireEvent.click(screen.getByText(pt.Perfil.perigo.confirmar));
    await waitFor(() => expect(excluir).toHaveBeenCalledWith("errado@exemplo.com"));
    expect(await screen.findByText(pt.errosApp.CONFIRMACAO_INVALIDA)).toBeInTheDocument();
  });

  it("redirect lançado pela action ao trocar o idioma é repassado, não vira falha", async () => {
    const redirectErro = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;replace;/en/app/perfil;307;",
    });
    const salvar = vi.fn(async () => {
      throw redirectErro;
    });
    montar({ salvar });
    const naoTratadas: unknown[] = [];
    const antigos = process.listeners("unhandledRejection");
    process.removeAllListeners("unhandledRejection");
    process.on("unhandledRejection", (e) => naoTratadas.push(e));
    try {
      fireEvent.click(await screen.findByText(pt.Perfil.salvar));
      await waitFor(() => expect(naoTratadas).toContain(redirectErro));
      expect(screen.queryByText(pt.Perfil.falha)).toBeNull();
    } finally {
      process.removeAllListeners("unhandledRejection");
      for (const l of antigos) process.on("unhandledRejection", l);
    }
  });

  it("erro comum ao salvar mostra a falha", async () => {
    montar({
      salvar: vi.fn(async () => {
        throw new Error("rede");
      }),
    });
    fireEvent.click(await screen.findByText(pt.Perfil.salvar));
    expect(await screen.findByText(pt.Perfil.falha)).toBeInTheDocument();
  });
});
