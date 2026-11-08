import { describe, expect, it } from "vitest";
import {
  diaBrasilia,
  periodoBrasilia,
  segundosAteProximoDia,
  segundosAteProximoMes,
} from "../../src/server/quota/tempo";

describe("tempo em Brasília", () => {
  it("02:59:59 UTC ainda é o dia anterior em BRT", () => {
    const t = new Date("2026-11-09T02:59:59Z");
    expect(diaBrasilia(t)).toBe("2026-11-08");
    expect(segundosAteProximoDia(t)).toBe(1);
  });
  it("03:00:00 UTC já é o novo dia", () => {
    expect(diaBrasilia(new Date("2026-11-09T03:00:00Z"))).toBe("2026-11-09");
    expect(segundosAteProximoDia(new Date("2026-11-09T03:00:00Z"))).toBe(86400);
  });
  it("período muda à meia-noite de Brasília", () => {
    expect(periodoBrasilia(new Date("2026-12-01T02:00:00Z"))).toBe("2026-11");
    expect(periodoBrasilia(new Date("2026-12-01T03:00:00Z"))).toBe("2026-12");
  });
  it("segundos até o próximo mês", () => {
    expect(segundosAteProximoMes(new Date("2026-11-30T12:00:00Z"))).toBe(15 * 3600);
    expect(segundosAteProximoMes(new Date("2026-12-31T12:00:00Z"))).toBe(15 * 3600);
  });
});
