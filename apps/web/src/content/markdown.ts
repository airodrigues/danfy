/** Subconjunto mínimo de Markdown para as páginas legais: ##, ###, parágrafos e listas com "- ". */
export type Bloco =
  | { tipo: "h2" | "h3" | "p"; texto: string }
  | { tipo: "ul"; itens: string[] };

export function analisarMarkdown(fonte: string): { titulo: string; blocos: Bloco[] } {
  const linhas = fonte.replace(/\r\n?/g, "\n").split("\n");
  let titulo = "";
  const blocos: Bloco[] = [];
  let paragrafo: string[] = [];
  let lista: string[] | null = null;

  const fecharParagrafo = () => {
    if (paragrafo.length) blocos.push({ tipo: "p", texto: paragrafo.join(" ") });
    paragrafo = [];
  };
  const fecharLista = () => {
    if (lista) blocos.push({ tipo: "ul", itens: lista });
    lista = null;
  };

  for (const bruta of linhas) {
    const linha = bruta.trimEnd();
    if (linha.trim() === "") {
      fecharParagrafo();
      fecharLista();
    } else if (linha.startsWith("# ")) {
      fecharParagrafo();
      fecharLista();
      titulo = linha.slice(2).trim();
    } else if (linha.startsWith("## ") || linha.startsWith("### ")) {
      fecharParagrafo();
      fecharLista();
      const h3 = linha.startsWith("### ");
      blocos.push({ tipo: h3 ? "h3" : "h2", texto: linha.slice(h3 ? 4 : 3).trim() });
    } else if (linha.startsWith("- ")) {
      fecharParagrafo();
      (lista ??= []).push(linha.slice(2).trim());
    } else if (lista) {
      lista[lista.length - 1] += ` ${linha.trim()}`;
    } else {
      paragrafo.push(linha.trim());
    }
  }
  fecharParagrafo();
  fecharLista();
  return { titulo, blocos };
}
