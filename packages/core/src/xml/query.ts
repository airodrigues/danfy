export const NFSE_NS = "http://www.sped.fazenda.gov.br/nfse";

/** Localiza um elemento por caminho relativo "a/b/c", todos no namespace NFS-e. Primeira correspondência em cada nível. */
export function q(ctx: Node, path: string): Element | null {
  let cur: Node = ctx;
  for (const name of path.split("/").filter(Boolean)) {
    let found: Element | null = null;
    for (let n = cur.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 1 && (n as Element).localName === name && (n as Element).namespaceURI === NFSE_NS) {
        found = n as Element;
        break;
      }
    }
    if (!found) return null;
    cur = found;
  }
  return cur === ctx ? null : (cur as Element);
}

/** Texto aparado do elemento, ou undefined se ausente/vazio. */
export function text(ctx: Node, path: string): string | undefined {
  const t = q(ctx, path)?.textContent?.trim();
  return t ? t : undefined;
}
