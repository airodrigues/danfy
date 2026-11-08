import { afterEach, describe, expect, it, vi } from "vitest";
import { enviarParaGeracao } from "../../src/ui/public/gerar-danfse";

afterEach(() => vi.unstubAllGlobals());

function resposta(canal?: string) {
  return new Response(new Uint8Array([37, 80, 68, 70]), {
    status: 200,
    headers: {
      "X-Danfy-Numero": encodeURIComponent("12 34"),
      "X-Danfy-Prestador": encodeURIComponent("Açaí Ltda"),
      ...(canal ? { "X-Danfy-Canal": canal } : {}),
    },
  });
}

async function enviar(canal?: string) {
  vi.stubGlobal("fetch", vi.fn(async () => resposta(canal)));
  return enviarParaGeracao({ nota: new File(["x"], "n.xml"), locale: "pt" });
}

describe("enviarParaGeracao", () => {
  it("canal web quando o servidor informa sessão; anônimo caso contrário", async () => {
    const web = await enviar("web");
    const anon = await enviar();
    expect(web.ok && web.canal).toBe("web");
    expect(anon.ok && anon.canal).toBe("anonimo");
  });
  it("decodifica número e prestador", async () => {
    const r = await enviar();
    expect(r.ok && r.meta.numero).toBe("12 34");
    expect(r.ok && r.meta.prestador).toBe("Açaí Ltda");
  });
});
