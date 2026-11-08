import { describe, expect, it, vi } from "vitest";
import { cadastrarTotp, estadoMfa, verificarTotp, type SupabaseMfaLike } from "../../src/server/identity/mfa";

type Fator = { id: string; factor_type: string; status: string };

function simular(fatores: Fator[], over: Partial<SupabaseMfaLike["auth"]["mfa"]> = {}) {
  const mfa = {
    listFactors: vi.fn(async () => ({ data: { all: fatores }, error: null })),
    enroll: vi.fn(async () => ({
      data: { id: "novo", totp: { qr_code: "data:image/svg+xml;utf8,<svg/>", secret: "SEGREDO", uri: "otpauth://x" } },
      error: null,
    })),
    unenroll: vi.fn(async () => ({ data: {}, error: null })),
    challenge: vi.fn(async () => ({ data: { id: "desafio" }, error: null })),
    verify: vi.fn(async () => ({ data: {}, error: null })),
    ...over,
  };
  return { supabase: { auth: { mfa } } as SupabaseMfaLike, mfa };
}

describe("estadoMfa", () => {
  it("sem fator TOTP verificado pede cadastro; fator pendente não conta", async () => {
    const { supabase } = simular([{ id: "p", factor_type: "totp", status: "unverified" }]);
    expect(await estadoMfa(supabase)).toEqual({ modo: "cadastro" });
  });
  it("com fator TOTP verificado pede desafio", async () => {
    const { supabase } = simular([{ id: "f1", factor_type: "totp", status: "verified" }]);
    expect(await estadoMfa(supabase)).toEqual({ modo: "desafio", fatorId: "f1" });
  });
});

describe("cadastrarTotp", () => {
  it("remove fatores pendentes antigos e devolve o QR como veio do Supabase", async () => {
    const { supabase, mfa } = simular([{ id: "p", factor_type: "totp", status: "unverified" }]);
    const r = await cadastrarTotp(supabase);
    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: "p" });
    expect(mfa.enroll).toHaveBeenCalledWith({ factorType: "totp" });
    expect(r).toEqual({ fatorId: "novo", qr: "data:image/svg+xml;utf8,<svg/>", segredo: "SEGREDO" });
  });
  it("não cadastra de novo quando já existe fator verificado", async () => {
    const { supabase, mfa } = simular([{ id: "f1", factor_type: "totp", status: "verified" }]);
    await expect(cadastrarTotp(supabase)).rejects.toThrow("MFA_JA_CADASTRADO");
    expect(mfa.enroll).not.toHaveBeenCalled();
  });
});

describe("verificarTotp", () => {
  it("faz challenge e verify com o código de 6 dígitos", async () => {
    const { supabase, mfa } = simular([]);
    expect(await verificarTotp(supabase, "f1", "123456")).toBe(true);
    expect(mfa.challenge).toHaveBeenCalledWith({ factorId: "f1" });
    expect(mfa.verify).toHaveBeenCalledWith({ factorId: "f1", challengeId: "desafio", code: "123456" });
  });
  it("código mal formado nem chama o Supabase", async () => {
    const { supabase, mfa } = simular([]);
    expect(await verificarTotp(supabase, "f1", "12ab")).toBe(false);
    expect(mfa.challenge).not.toHaveBeenCalled();
  });
  it("código errado devolve false", async () => {
    const { supabase } = simular([], { verify: vi.fn(async () => ({ data: null, error: { message: "x" } })) });
    expect(await verificarTotp(supabase, "f1", "000000")).toBe(false);
  });
});
