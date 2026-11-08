import { DanfyError } from "@danfy/core";
import { describe, expect, it, vi } from "vitest";
import { verificarTurnstile } from "../../src/server/identity/turnstile";

const resp = (corpo: unknown) => vi.fn(async () => new Response(JSON.stringify(corpo)));

describe("turnstile", () => {
  it("success false → NAO_AUTENTICADO/TURNSTILE", async () => {
    const f = resp({ success: false });
    const e = await verificarTurnstile("tok", "1.1.1.1", { secret: "s", fetch: f }).catch((x) => x);
    expect(e).toBeInstanceOf(DanfyError);
    expect(e.codigo).toBe("NAO_AUTENTICADO");
    expect(e.detalhes).toEqual({ motivo: "TURNSTILE" });
  });

  it("token ausente não chama fetch", async () => {
    const f = resp({ success: true });
    const e = await verificarTurnstile(undefined, null, { secret: "s", fetch: f }).catch((x) => x);
    expect(e.detalhes).toEqual({ motivo: "TURNSTILE" });
    expect(f).not.toHaveBeenCalled();
  });

  it("success true resolve e envia segredo, token e ip", async () => {
    const f = resp({ success: true });
    await expect(verificarTurnstile("tok", "9.9.9.9", { secret: "seg", fetch: f })).resolves.toBeUndefined();
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(init.method).toBe("POST");
    const p = new URLSearchParams(String(init.body));
    expect(p.get("secret")).toBe("seg");
    expect(p.get("response")).toBe("tok");
    expect(p.get("remoteip")).toBe("9.9.9.9");
  });

  it("falha de rede ou resposta inválida → TURNSTILE", async () => {
    const falha = vi.fn(async () => {
      throw new Error("rede");
    });
    const e1 = await verificarTurnstile("t", null, { secret: "s", fetch: falha }).catch((x) => x);
    expect(e1.detalhes).toEqual({ motivo: "TURNSTILE" });
    const e2 = await verificarTurnstile("t", null, {
      secret: "s",
      fetch: vi.fn(async () => new Response("não json")),
    }).catch((x) => x);
    expect(e2.detalhes).toEqual({ motivo: "TURNSTILE" });
  });

  it("fetch que nunca resolve estoura o timeout → TURNSTILE", async () => {
    const pendurado = vi.fn(
      (_u: unknown, init?: RequestInit) =>
        new Promise<Response>((_, rej) => {
          init?.signal?.addEventListener("abort", () => rej(new Error("abortado")));
        }),
    ) as unknown as typeof fetch;
    const e = await verificarTurnstile("t", null, { secret: "s", fetch: pendurado, timeoutMs: 20 }).catch((x) => x);
    expect(e).toBeInstanceOf(DanfyError);
    expect(e.detalhes).toEqual({ motivo: "TURNSTILE" });
  });
});
