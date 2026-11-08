import { describe, expect, it, vi } from "vitest";
import { criarEnviadorMemoria, criarEnviadorResend } from "../../src/server/email";

describe("e-mail", () => {
  it("Resend: monta o corpo e o cabeçalho Authorization", async () => {
    const fetchFalso = vi.fn(async () => new Response("{}", { status: 200 }));
    const e = criarEnviadorResend({ apiKey: "re_chave", from: "Danfy <no-reply@danfy.com.br>", fetch: fetchFalso as never });
    await e.enviar({ para: "admin@exemplo.com", assunto: "Assunto", texto: "Corpo" });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFalso.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["Authorization"]).toBe("Bearer re_chave");
    expect(JSON.parse(init.body as string)).toEqual({
      from: "Danfy <no-reply@danfy.com.br>",
      to: "admin@exemplo.com",
      subject: "Assunto",
      text: "Corpo",
    });
  });

  it("Resend: resposta de erro lança sem vazar o conteúdo", async () => {
    const fetchFalso = vi.fn(async () => new Response("segredo", { status: 422 }));
    const e = criarEnviadorResend({ apiKey: "k", from: "a@b.c", fetch: fetchFalso as never });
    await expect(e.enviar({ para: "x@y.z", assunto: "s", texto: "t" })).rejects.toThrow("422");
  });

  it("memória: acumula as mensagens", async () => {
    const e = criarEnviadorMemoria();
    await e.enviar({ para: "a@b.c", assunto: "s", texto: "t" });
    expect(e.enviados).toEqual([{ para: "a@b.c", assunto: "s", texto: "t" }]);
  });
});

describe("e-mail: robustez", () => {
  it("assunto sem CR/LF (injeção de cabeçalho)", async () => {
    const fetchFalso = vi.fn(async () => new Response("{}", { status: 200 }));
    const e = criarEnviadorResend({ apiKey: "k", from: "a@b.c", fetch: fetchFalso as never });
    await e.enviar({ para: "x@y.z", assunto: "Linha1\r\nBcc: evil@x.y\nL3", texto: "t" });
    const init = (fetchFalso.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(init.body as string).subject).toBe("Linha1 Bcc: evil@x.y L3");
  });

  it("passa um AbortSignal e o tempo esgotado rejeita", async () => {
    const fetchPendurado = vi.fn(
      (_u: string, init: RequestInit) =>
        new Promise<Response>((_, rej) => init.signal!.addEventListener("abort", () => rej(init.signal!.reason))),
    );
    const e = criarEnviadorResend({ apiKey: "k", from: "a@b.c", fetch: fetchPendurado as never, timeoutMs: 20 });
    await expect(e.enviar({ para: "x@y.z", assunto: "s", texto: "t" })).rejects.toThrow();
    expect(fetchPendurado.mock.calls[0]![1].signal).toBeInstanceOf(AbortSignal);
  });

  it("o padrão é 5000 ms", async () => {
    const espiao = vi.spyOn(AbortSignal, "timeout");
    const fetchFalso = vi.fn(async () => new Response("{}", { status: 200 }));
    await criarEnviadorResend({ apiKey: "k", from: "a@b.c", fetch: fetchFalso as never }).enviar({
      para: "x@y.z",
      assunto: "s",
      texto: "t",
    });
    expect(espiao).toHaveBeenCalledWith(5000);
    espiao.mockRestore();
  });
});
