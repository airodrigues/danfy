export const DESTINO_PADRAO = "/pt/app";

/** Só caminhos relativos do próprio site: começam com uma única "/" e não têm barra invertida nem controle. */
export function proximoSeguro(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return DESTINO_PADRAO;
  if (next.includes("\\")) return DESTINO_PADRAO;
  for (const c of next) {
    const n = c.charCodeAt(0);
    if (n < 0x20 || n === 0x7f) return DESTINO_PADRAO;
  }
  return next;
}
