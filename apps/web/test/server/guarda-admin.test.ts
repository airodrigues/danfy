import { describe, expect, it, vi } from "vitest";
import { exigirAdmin } from "../../src/server/identity/guarda-admin";
import type { Sessao } from "../../src/server/identity/session";

const base: Sessao = { userId: "u1", orgId: "o1", email: "a@b.c", isAdmin: true, aal: "aal2" };

function ganchos() {
  return {
    naoEncontrado: vi.fn((): never => {
      throw new Error("NOT_FOUND");
    }),
    redirecionar: vi.fn((destino: string): never => {
      throw new Error(`REDIRECT:${destino}`);
    }),
  };
}

describe("exigirAdmin", () => {
  it("não admin vira notFound (não revela a área)", async () => {
    const g = ganchos();
    await expect(
      exigirAdmin(async () => ({ ...base, isAdmin: false }), "pt", g.naoEncontrado, g.redirecionar),
    ).rejects.toThrow("NOT_FOUND");
    expect(g.redirecionar).not.toHaveBeenCalled();
  });

  it("sem sessão também vira notFound", async () => {
    const g = ganchos();
    await expect(exigirAdmin(async () => null, "pt", g.naoEncontrado, g.redirecionar)).rejects.toThrow("NOT_FOUND");
  });

  it("admin com aal1 vai para /{locale}/admin/mfa", async () => {
    const g = ganchos();
    await expect(
      exigirAdmin(async () => ({ ...base, aal: "aal1" }), "pt", g.naoEncontrado, g.redirecionar),
    ).rejects.toThrow("REDIRECT:/pt/admin/mfa");
    await expect(
      exigirAdmin(async () => ({ ...base, aal: "aal1" }), "en", g.naoEncontrado, g.redirecionar),
    ).rejects.toThrow("REDIRECT:/en/admin/mfa");
  });

  it("admin com aal2 passa", async () => {
    const g = ganchos();
    await expect(exigirAdmin(async () => base, "pt", g.naoEncontrado, g.redirecionar)).resolves.toEqual(base);
    expect(g.naoEncontrado).not.toHaveBeenCalled();
    expect(g.redirecionar).not.toHaveBeenCalled();
  });

  it("na página de MFA (permitirAal1) o admin aal1 passa, mas não admin continua barrado", async () => {
    const g = ganchos();
    await expect(
      exigirAdmin(async () => ({ ...base, aal: "aal1" }), "pt", g.naoEncontrado, g.redirecionar, { permitirAal1: true }),
    ).resolves.toMatchObject({ aal: "aal1" });
    await expect(
      exigirAdmin(async () => ({ ...base, isAdmin: false }), "pt", g.naoEncontrado, g.redirecionar, { permitirAal1: true }),
    ).rejects.toThrow("NOT_FOUND");
  });
});
