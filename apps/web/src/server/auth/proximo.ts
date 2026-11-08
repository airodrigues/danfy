export const DESTINO_PADRAO = "/pt/app";

const BASE = "https://danfy.invalid";

function decodificar(v: string): string | null {
  try {
    return decodeURIComponent(v);
  } catch {
    return null;
  }
}

/**
 * Só caminhos do próprio site. A entrada é resolvida com `new URL(next, origem)`; precisa continuar na
 * mesma origem, sem barra invertida (nem codificada) e sem "//" no início do caminho (nem codificado).
 * Devolve `pathname + search`.
 */
export function proximoSeguro(next: string | null | undefined): string {
  if (!next || !next.startsWith("/")) return DESTINO_PADRAO;
  for (const c of next) {
    const n = c.charCodeAt(0);
    if (c === "\\" || n < 0x20 || n === 0x7f) return DESTINO_PADRAO;
  }
  let url: URL;
  try {
    url = new URL(next, BASE);
  } catch {
    return DESTINO_PADRAO;
  }
  if (url.origin !== BASE || url.pathname.startsWith("//")) return DESTINO_PADRAO;
  const decodificado = decodificar(url.pathname);
  if (decodificado === null || decodificado.startsWith("//") || decodificado.includes("\\")) return DESTINO_PADRAO;
  return url.pathname + url.search;
}
