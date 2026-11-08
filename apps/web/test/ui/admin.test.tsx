// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import pt from "../../messages/pt.json";
import { Limites } from "../../src/app/[locale]/(admin)/admin/limites/Limites";
import { Mfa } from "../../src/app/[locale]/(admin)/admin/mfa/Mfa";
import { VisaoGeral } from "../../src/app/[locale]/(admin)/admin/VisaoGeral";
import { FAIXAS, PADROES } from "../../src/server/settings";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/pt/admin",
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

function digitar(rotulo: string, valor: string) {
  const el = document.querySelector(`[accessible-name="${rotulo}"]`) as HTMLElement | null;
  expect(el).not.toBeNull();
  (el as unknown as { value: string }).value = valor;
  fireEvent.input(el!);
}

describe("Limites", () => {
  it("pede confirmação antes de salvar e envia só o que mudou", async () => {
    const salvar = vi.fn(async () => ({ ok: true as const }));
    com(<Limites atuais={PADROES} faixas={FAIXAS} salvar={salvar} />);
    digitar(pt.Admin.limites.campos.retencao_dias, "30");
    fireEvent.click(screen.getByText(pt.Admin.limites.revisar));
    expect(salvar).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByText(pt.Admin.limites.confirmar));
    await waitFor(() => expect(salvar).toHaveBeenCalledWith({ retencao_dias: 30 }));
    expect(await screen.findByText(pt.Admin.limites.salvo)).toBeInTheDocument();
  });

  it("valor fora da faixa mostra erro e não chama o servidor", async () => {
    const salvar = vi.fn(async () => ({ ok: true as const }));
    com(<Limites atuais={PADROES} faixas={FAIXAS} salvar={salvar} />);
    digitar(pt.Admin.limites.campos.retencao_dias, "99999");
    fireEvent.click(screen.getByText(pt.Admin.limites.revisar));
    expect(await screen.findByText("Valor fora da faixa permitida (1 a 3650).")).toBeInTheDocument();
    expect(salvar).not.toHaveBeenCalled();
  });
});

describe("Limites (e-mails)", () => {
  it("mostra o grupo E-mails com a ajuda do fallback e confirma de -> para com texto", async () => {
    const salvar = vi.fn(async () => ({ ok: true as const }));
    com(<Limites atuais={PADROES} faixas={FAIXAS} salvar={salvar} />);
    expect(screen.getByText(pt.Admin.limites.grupoEmails)).toBeInTheDocument();
    expect(screen.getByText(pt.Admin.limites.ajuda.aviso_email)).toBeInTheDocument();
    digitar(pt.Admin.limites.campos.aviso_email, " avisos@exemplo.com ");
    fireEvent.click(screen.getByText(pt.Admin.limites.revisar));
    expect(await screen.findByText((c) => c.includes("de vazio (usa ADMIN_NOTIFY_EMAIL) para avisos@exemplo.com"))).toBeInTheDocument();
    expect(salvar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(pt.Admin.limites.confirmar));
    await waitFor(() => expect(salvar).toHaveBeenCalledWith({ aviso_email: "avisos@exemplo.com" }));
  });

  it("e-mail inválido, ou contato vazio, mostra erro e não chama o servidor", async () => {
    const salvar = vi.fn(async () => ({ ok: true as const }));
    com(<Limites atuais={PADROES} faixas={FAIXAS} salvar={salvar} />);
    digitar(pt.Admin.limites.campos.contato_email, "");
    digitar(pt.Admin.limites.campos.aviso_email, "nao-e-email");
    fireEvent.click(screen.getByText(pt.Admin.limites.revisar));
    expect(await screen.findAllByText(pt.Admin.limites.erroEmail)).toHaveLength(2);
    expect(salvar).not.toHaveBeenCalled();
  });
});

describe("Mfa", () => {
  it("sem fator: configura, mostra o QR como imagem e verifica o código", async () => {
    const iniciar = vi.fn(async () => ({ ok: true as const, fatorId: "f1", qr: "data:image/svg+xml;utf8,<svg/>", segredo: "ABC" }));
    const verificar = vi.fn(async () => ({ ok: true }));
    const concluir = vi.fn();
    com(<Mfa locale="pt" estado={{ modo: "cadastro" }} iniciar={iniciar} verificar={verificar} concluir={concluir} />);
    fireEvent.click(screen.getByText(pt.Admin.mfa.configurar));
    const img = await screen.findByAltText(pt.Admin.mfa.qrAlt);
    expect(img).toHaveAttribute("src", "data:image/svg+xml;utf8,<svg/>");
    digitar(pt.Admin.mfa.codigo, "123456");
    fireEvent.click(screen.getByText(pt.Admin.mfa.verificar));
    await waitFor(() => expect(verificar).toHaveBeenCalledWith("f1", "123456"));
    expect(concluir).toHaveBeenCalledWith("/pt/admin");
  });

  it("com fator: vai direto ao desafio e mostra erro para código errado", async () => {
    const iniciar = vi.fn();
    const verificar = vi.fn(async () => ({ ok: false }));
    com(<Mfa locale="pt" estado={{ modo: "desafio", fatorId: "f9" }} iniciar={iniciar} verificar={verificar} />);
    expect(screen.queryByText(pt.Admin.mfa.configurar)).toBeNull();
    digitar(pt.Admin.mfa.codigo, "000000");
    fireEvent.click(screen.getByText(pt.Admin.mfa.verificar));
    expect(await screen.findByText(pt.Admin.mfa.erroCodigo)).toBeInTheDocument();
    expect(iniciar).not.toHaveBeenCalled();
  });
});

describe("VisaoGeral", () => {
  it("mostra os números além do gráfico", () => {
    const porDia = Array.from({ length: 30 }, (_, i) => ({ dia: `2026-10-${String(i + 1).padStart(2, "0")}`, sucesso: i, erro: 0 }));
    com(
      <VisaoGeral
        dados={{
          porDia,
          errosPorCodigo: [{ codigo: "XML_INVALIDO", total: 7 }],
          maioresOrgs: [{ orgId: "o", nome: "Acme", usado: 40, limite: 100 }],
          pedidosAbertos: 3,
        }}
      />,
    );
    expect(screen.getByRole("img", { name: pt.Admin.visao.graficoDescricao })).toBeInTheDocument();
    expect(screen.getByText("XML_INVALIDO")).toBeInTheDocument();
    expect(screen.getByText("Acme")).toBeInTheDocument();
    expect(screen.getByText(pt.Admin.visao.pedidosAbertos).parentElement).toHaveTextContent("3");
  });
});
