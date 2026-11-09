import { describe, expect, it } from "vitest";
import { resolverSenhaMin } from "../../src/server/auth/senha-min";

describe("resolverSenhaMin", () => {
  it("padrão é 10 sem configuração", () => {
    expect(resolverSenhaMin({})).toBe(10);
    expect(resolverSenhaMin({ DANFY_SENHA_MIN: "" })).toBe(10);
  });
  it("aceita inteiros de 6 a 72 fora de produção", () => {
    expect(resolverSenhaMin({ DANFY_SENHA_MIN: "6" })).toBe(6);
    expect(resolverSenhaMin({ DANFY_SENHA_MIN: " 12 " })).toBe(12);
    expect(resolverSenhaMin({ DANFY_SENHA_MIN: "72", DANFY_ENV: "dev" })).toBe(72);
  });
  it.each(["5", "73", "abc", "6.5", "-8", "0", "1e1"])("valor inválido %s volta ao padrão", (v) => {
    expect(resolverSenhaMin({ DANFY_SENHA_MIN: v })).toBe(10);
  });
  it("produção nunca fica abaixo de 10", () => {
    expect(resolverSenhaMin({ DANFY_SENHA_MIN: "6", DANFY_ENV: "prod" })).toBe(10);
    expect(resolverSenhaMin({ DANFY_SENHA_MIN: "6", VERCEL_ENV: "production" })).toBe(10);
    expect(resolverSenhaMin({ DANFY_SENHA_MIN: "16", DANFY_ENV: "prod" })).toBe(16);
  });

  it("homologação na Vercel (deploy de Production com DANFY_ENV=dev) aceita o mínimo menor", () => {
    expect(resolverSenhaMin({ DANFY_SENHA_MIN: "6", VERCEL_ENV: "production", DANFY_ENV: "dev" })).toBe(6);
    // Sem DANFY_ENV explícito, um deploy de Production da Vercel continua tratado como produção.
    expect(resolverSenhaMin({ DANFY_SENHA_MIN: "6", VERCEL_ENV: "production" })).toBe(10);
  });
});
