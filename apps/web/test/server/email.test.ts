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
