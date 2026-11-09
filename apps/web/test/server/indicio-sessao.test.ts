import { describe, expect, it } from "vitest";
import { temIndicioDeSessao } from "../../src/server/identity/indicio-sessao";

describe("temIndicioDeSessao", () => {
  it("reconhece o cookie de sessão do Supabase, inteiro ou dividido", () => {
    expect(temIndicioDeSessao(["sb-abc123-auth-token"])).toBe(true);
    expect(temIndicioDeSessao(["dfy-tema", "sb-abc123-auth-token.0", "sb-abc123-auth-token.1"])).toBe(true);
  });
  it("sem o cookie de sessão (ou só o verificador do PKCE) não há indício", () => {
    expect(temIndicioDeSessao([])).toBe(false);
    expect(temIndicioDeSessao(["dfy-tema", "sb-abc123-auth-token-code-verifier"])).toBe(false);
  });
});
