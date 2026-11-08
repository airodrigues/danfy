import { afterEach, describe, expect, it, vi } from "vitest";
import { PADROES } from "../../src/server/settings";
import { lerSettingsPublicas } from "../../src/server/settings/publicas";

describe("lerSettingsPublicas", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("sem banco devolve os padrões e registra o fallback sem conteúdo", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    expect(await lerSettingsPublicas()).toEqual(PADROES);
    const linha = JSON.parse(spy.mock.calls[0]![0] as string);
    expect(linha).toMatchObject({ nivel: "erro", evento: "settings_fallback", motivo: "SETTINGS_FALLBACK" });
    expect(JSON.stringify(linha)).not.toMatch(/DATABASE_URL/);
  });
});
