export type Linguagem = "curl" | "node" | "python" | "csharp";
export type Exemplos = Record<"multipart" | "json", Record<Linguagem, string>>;

/** Exemplos de chamada à API; `base` é a URL do site (obterSiteUrl()). */
export function montarExemplos(base: string): Exemplos {
  const url = `${base}/api/v1/danfse`;
  return {
    multipart: {
      curl: `curl -X POST ${url} \\
  -H "Authorization: Bearer dfy_live_..." \\
  -F "xml=@nota.xml" \\
  -o DANFSe.pdf`,
      node: `import { readFile, writeFile } from "node:fs/promises";

const form = new FormData();
form.append("xml", new Blob([await readFile("nota.xml")]), "nota.xml");

const resp = await fetch("${url}", {
  method: "POST",
  headers: { Authorization: "Bearer dfy_live_..." },
  body: form,
});
if (!resp.ok) throw new Error(JSON.stringify(await resp.json()));
await writeFile("DANFSe.pdf", Buffer.from(await resp.arrayBuffer()));`,
      python: `import requests

with open("nota.xml", "rb") as f:
    resp = requests.post(
        "${url}",
        headers={"Authorization": "Bearer dfy_live_..."},
        files={"xml": ("nota.xml", f, "application/xml")},
    )
resp.raise_for_status()
with open("DANFSe.pdf", "wb") as saida:
    saida.write(resp.content)`,
      csharp: `using var http = new HttpClient();
http.DefaultRequestHeaders.Add("Authorization", "Bearer dfy_live_...");

using var form = new MultipartFormDataContent();
form.Add(new ByteArrayContent(await File.ReadAllBytesAsync("nota.xml")), "xml", "nota.xml");

using var resp = await http.PostAsync("${url}", form);
resp.EnsureSuccessStatusCode();
await File.WriteAllBytesAsync("DANFSe.pdf", await resp.Content.ReadAsByteArrayAsync());`,
    },
    json: {
      curl: `curl -X POST ${url} \\
  -H "Authorization: Bearer dfy_live_..." \\
  -H "Content-Type: application/xml" \\
  -H "Accept: application/json" \\
  --data-binary @nota.xml`,
      node: `import { readFile } from "node:fs/promises";

const resp = await fetch("${url}", {
  method: "POST",
  headers: {
    Authorization: "Bearer dfy_live_...",
    "Content-Type": "application/xml",
    Accept: "application/json",
  },
  body: await readFile("nota.xml"),
});
const corpo = await resp.json();
if (!resp.ok) throw new Error(corpo.codigo + ": " + corpo.mensagem);
console.log(corpo.numero, corpo.pdfUrl); // pdfBase64 traz o PDF`,
      python: `import requests

with open("nota.xml", "rb") as f:
    resp = requests.post(
        "${url}",
        headers={
            "Authorization": "Bearer dfy_live_...",
            "Content-Type": "application/xml",
            "Accept": "application/json",
        },
        data=f.read(),
    )
corpo = resp.json()
resp.raise_for_status()
print(corpo["numero"], corpo["pdfUrl"])  # pdfBase64 traz o PDF`,
      csharp: `using System.Net.Http.Headers;

using var http = new HttpClient();
using var req = new HttpRequestMessage(HttpMethod.Post, "${url}");
req.Headers.Add("Authorization", "Bearer dfy_live_...");
req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
req.Content = new ByteArrayContent(await File.ReadAllBytesAsync("nota.xml"));
req.Content.Headers.ContentType = new MediaTypeHeaderValue("application/xml");

using var resp = await http.SendAsync(req);
Console.WriteLine(await resp.Content.ReadAsStringAsync()); // numero, pdfUrl, pdfBase64`,
    },
  };
}
