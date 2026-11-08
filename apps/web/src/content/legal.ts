import { readFile } from "node:fs/promises";
import path from "node:path";
import { analisarMarkdown, type Bloco } from "./markdown";

export type DocumentoLegal = "privacidade" | "termos";

/** Lê content/{doc}.{locale}.md (texto no repositório, renderizado no servidor) e preenche os marcadores. */
export async function carregarLegal(
  doc: DocumentoLegal,
  locale: "pt" | "en",
  { retencaoDias, contato }: { retencaoDias: number; contato: string },
): Promise<{ titulo: string; blocos: Bloco[] }> {
  const arquivo = path.join(process.cwd(), "content", `${doc}.${locale}.md`);
  const fonte = (await readFile(arquivo, "utf8"))
    .replaceAll("{{DIAS}}", String(retencaoDias))
    .replaceAll("{{CONTATO}}", () => contato);
  return analisarMarkdown(fonte);
}
