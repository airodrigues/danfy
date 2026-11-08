import { DanfyError } from "@danfy/core";
import { describe, expect, it } from "vitest";
import { cotaDoErro } from "../../src/server/http/resposta";

describe("cotaDoErro", () => {
  it("429 de cota traz limite e restante zero", () => {
    expect(cotaDoErro(new DanfyError("LIMITE_EXCEDIDO", { limite: 10 }))).toEqual({
      "X-Danfy-Quota-Limit": "10",
      "X-Danfy-Quota-Remaining": "0",
    });
  });
  it("429 de rajada não emite cabeçalhos de cota", () => {
    expect(cotaDoErro(new DanfyError("LIMITE_EXCEDIDO", { limite: 5, escopo: "rajada" }))).toBeUndefined();
  });
  it("outros erros não emitem", () => {
    expect(cotaDoErro(new Error("x"))).toBeUndefined();
  });
});
