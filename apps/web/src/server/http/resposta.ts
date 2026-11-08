import { DanfyError } from "@danfy/core";

export function cabecalhosDeCota(limite: number, restante: number): Record<string, string> {
  return { "X-Danfy-Quota-Limit": String(limite), "X-Danfy-Quota-Remaining": String(restante) };
}

/** Cabeçalhos de cota de um erro apenas quando já são conhecidos (429 traz o limite em `detalhes`). */
export function cotaDoErro(e: unknown): Record<string, string> | undefined {
  if (e instanceof DanfyError && e.codigo === "LIMITE_EXCEDIDO") {
    // Rajada (limite por minuto) não é a cota diária/mensal: não emite os cabeçalhos de cota.
    if (e.detalhes?.["escopo"] === "rajada") return undefined;
    const limite = e.detalhes?.["limite"];
    if (typeof limite === "number") return cabecalhosDeCota(limite, 0);
  }
  return undefined;
}

/** `attachment` com nome seguro: só a chave de 50 dígitos entra no nome do arquivo. */
export function contentDispositionPdf(chave: string): string {
  return `attachment; filename="${/^\d{50}$/.test(chave) ? `DANFSe-${chave}` : "DANFSe"}.pdf"`;
}
