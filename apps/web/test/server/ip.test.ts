import { describe, expect, it } from "vitest";
import { hashIp, ipDaRequisicao } from "../../src/server/identity/ip";

describe("ip", () => {
  it("hashIp determinÃ­stico, 64 hex, depende do segredo", () => {
    const a = hashIp("1.2.3.4", "s");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIp("1.2.3.4", "s")).toBe(a);
    expect(hashIp("1.2.3.4", "outro")).not.toBe(a);
    expect(hashIp("1.2.3.5", "s")).not.toBe(a);
  });

  it("segredo vazio é erro de programação", () => {
    expect(() => hashIp("1.2.3.4", "")).toThrow(Error);
  });

  it("prefere x-real-ip; senÃ£o primeiro de x-forwarded-for; senÃ£o null", () => {
    expect(ipDaRequisicao(new Headers({ "x-real-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }))).toBe("1.1.1.1");
    expect(ipDaRequisicao(new Headers({ "x-forwarded-for": " 2.2.2.2 , 3.3.3.3" }))).toBe("2.2.2.2");
    expect(ipDaRequisicao(new Headers())).toBeNull();
  });
});
