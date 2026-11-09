import { DanfyError } from "@danfy/core";
import { describe, expect, it } from "vitest";
import { lerEntrada } from "../../src/server/http/input";

const MAX = 1_048_576;
const enc = new TextEncoder();

async function erroDe(p: Promise<unknown>): Promise<DanfyError> {
  try {
    await p;
  } catch (e) {
    return e as DanfyError;
  }
  throw new Error("não lançou");
}

function streamContador(totalBytes: number) {
  const estado = { puxados: 0 };
  const bloco = new Uint8Array(64 * 1024).fill(65);
  let enviados = 0;
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(c) {
        if (enviados >= totalBytes) return c.close();
        estado.puxados++;
        enviados += bloco.length;
        c.enqueue(bloco);
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, estado };
}

function reqStream(stream: ReadableStream<Uint8Array>, headers: Record<string, string>) {
  return new Request("http://x/api", {
    method: "POST",
    headers,
    body: stream,
    duplex: "half",
  } as RequestInit);
}

describe("lerEntrada", () => {
  it("multipart com xml, evento, situacao e canhoto", async () => {
    const fd = new FormData();
    fd.set("xml", new Blob(["<NFSe/>"]), "a.xml");
    fd.set("evento", new Blob(["<evento/>"]), "e.xml");
    fd.set("situacao", "cancelada");
    fd.set("canhoto", "true");
    fd.set("cf-turnstile-response", "tok");
    const r = await lerEntrada(new Request("http://x/api", { method: "POST", body: fd }), MAX);
    expect(new TextDecoder().decode(r.xml)).toBe("<NFSe/>");
    expect(new TextDecoder().decode(r.eventoXml)).toBe("<evento/>");
    expect(r.situacao).toBe("cancelada");
    expect(r.canhoto).toBe(true);
    expect(r.turnstileToken).toBe("tok");
  });

  it("application/xml com ?canhoto=false", async () => {
    const r = await lerEntrada(
      new Request("http://x/api?canhoto=false&situacao=normal", {
        method: "POST",
        headers: { "content-type": "application/xml" },
        body: "<NFSe/>",
      }),
      MAX,
    );
    expect(r.canhoto).toBe(false);
    expect(r.situacao).toBe("normal");
    expect(r.xml.length).toBe(7);
  });

  it("stream chunked de 50 MB sem Content-Length falha cedo", async () => {
    const { stream, estado } = streamContador(50 * 1024 * 1024);
    const e = await erroDe(lerEntrada(reqStream(stream, { "content-type": "application/xml" }), MAX));
    expect(e.codigo).toBe("ARQUIVO_GRANDE");
    expect(estado.puxados).toBeLessThan(20);
  });

  it("multipart chunked enorme falha cedo", async () => {
    const { stream, estado } = streamContador(50 * 1024 * 1024);
    const e = await erroDe(
      lerEntrada(reqStream(stream, { "content-type": "multipart/form-data; boundary=zz" }), MAX),
    );
    expect(e.codigo).toBe("ARQUIVO_GRANDE");
    expect(estado.puxados).toBeLessThan(20);
  });

  it("Content-Length acima do limite não puxa nenhum bloco", async () => {
    const { stream, estado } = streamContador(50 * 1024 * 1024);
    const e = await erroDe(
      lerEntrada(
        reqStream(stream, { "content-type": "application/xml", "content-length": "99999999" }),
        MAX,
      ),
    );
    expect(e.codigo).toBe("ARQUIVO_GRANDE");
    expect(estado.puxados).toBe(0);
  });

  it("arquivo multipart acima de maxBytes (dentro da folga) é recusado", async () => {
    const fd = new FormData();
    fd.set("xml", new Blob([new Uint8Array(2000)]), "a.xml");
    const e = await erroDe(lerEntrada(new Request("http://x/api", { method: "POST", body: fd }), 1000));
    expect(e.codigo).toBe("ARQUIVO_GRANDE");
  });

  it("situacao inválida", async () => {
    const e = await erroDe(
      lerEntrada(
        new Request("http://x/api?situacao=xpto", {
          method: "POST",
          headers: { "content-type": "text/xml" },
          body: enc.encode("<a/>"),
        }),
        MAX,
      ),
    );
    expect(e.codigo).toBe("XML_MALFORMADO");
    expect(e.detalhes.motivo).toBe("ENTRADA");
  });

  it("content-type desconhecido e campo xml ausente", async () => {
    const e1 = await erroDe(
      lerEntrada(
        new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }),
        MAX,
      ),
    );
    expect(e1.detalhes.motivo).toBe("ENTRADA");
    const fd = new FormData();
    fd.set("situacao", "normal");
    const e2 = await erroDe(lerEntrada(new Request("http://x/api", { method: "POST", body: fd }), MAX));
    expect(e2.codigo).toBe("XML_MALFORMADO");
    expect(e2.detalhes.motivo).toBe("ENTRADA");
  });

  it("evento vazio (campo marcado sem arquivo, como no Postman) é tratado como ausente", async () => {
    for (const vazio of [new Blob([]), ""] as const) {
      const fd = new FormData();
      fd.set("xml", new Blob(["<NFSe/>"]), "a.xml");
      if (typeof vazio === "string") fd.set("evento", vazio);
      else fd.set("evento", vazio, "");
      const r = await lerEntrada(new Request("http://x/api", { method: "POST", body: fd }), MAX);
      expect(r.eventoXml).toBeUndefined();
    }
  });

  it("xml vazio é ENTRADA (não PARSE)", async () => {
    const fd = new FormData();
    fd.set("xml", new Blob([]), "");
    const e = await erroDe(lerEntrada(new Request("http://x/api", { method: "POST", body: fd }), MAX));
    expect(e.codigo).toBe("XML_MALFORMADO");
    expect(e.detalhes.motivo).toBe("ENTRADA");
  });

  it("campo xml enviado como texto não quebra", async () => {
    const fd = new FormData();
    fd.set("xml", "<NFSe/>");
    const r = await lerEntrada(new Request("http://x/api", { method: "POST", body: fd }), MAX);
    expect(r.xml.length).toBe(7);
  });
});
