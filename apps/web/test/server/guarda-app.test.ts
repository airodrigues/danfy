import { describe, expect, it, vi } from "vitest";
import { exigirSessao } from "../../src/server/identity/guarda";
import type { Sessao } from "../../src/server/identity/session";

const sessao: Sessao = { userId: "u1", orgId: "o1", email: "a@b.c", isAdmin: false, aal: "aal1" };

function redirecionar() {
  return vi.fn((destino: string): never => {
    throw new Error(`REDIRECT:${destino}`);
  });
}

describe("exigirSessao", () => {
  it("devolve a sessão quando existe", async () => {
    const redirect = redirecionar();
    await expect(exigirSessao(async () => sessao, "pt", "/pt/app", redirect)).resolves.toBe(sessao);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("sem sessão em pt redireciona para /pt/entrar com next codificado", async () => {
    const redirect = redirecionar();
    await expect(
      exigirSessao(async () => null, "pt", "/pt/app/chaves?x=1", redirect),
    ).rejects.toThrow("REDIRECT:/pt/entrar?next=%2Fpt%2Fapp%2Fchaves%3Fx%3D1");
  });

  it("sem sessão em en usa o pathname traduzido sign-in", async () => {
    const redirect = redirecionar();
    await expect(exigirSessao(async () => null, "en", "/en/app", redirect)).rejects.toThrow(
      "REDIRECT:/en/sign-in?next=%2Fen%2Fapp",
    );
  });

  it("caminho de outra origem não vira next", async () => {
    const redirect = redirecionar();
    await expect(exigirSessao(async () => null, "pt", "//evil.com", redirect)).rejects.toThrow(
      "REDIRECT:/pt/entrar?next=%2Fpt%2Fapp",
    );
  });

  it("rota profunda de geração sem sessão volta para /pt/entrar?next=<caminho codificado>", async () => {
    const id = "123e4567-e89b-42d3-a456-426614174000";
    const redirect = redirecionar();
    await expect(exigirSessao(async () => null, "pt", `/pt/app/geracoes/${id}`, redirect)).rejects.toThrow(
      `REDIRECT:/pt/entrar?next=%2Fpt%2Fapp%2Fgeracoes%2F${id}`,
    );
  });
});
