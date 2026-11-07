// Utilitários comuns dos mapeadores do DANFSe (NT-008 v1.02). Toda saída é string de exibição; ausente → DASH.

import { DASH, fmtMoney, fmtPct, toCents } from "../../format/money.js";
import { truncate } from "../../format/text.js";
import { domain, type DomainName } from "../../reference/domains.js";
import { q, text } from "../../xml/query.js";

/** Os dois blocos do documento: infNFSe (calculado pelo Sistema Nacional) e DPS/infDPS (declarado). */
export interface Ctx {
  nfse: Element;
  dps: Element | null;
}

export function ctxOf(infNFSe: Element): Ctx {
  return { nfse: infNFSe, dps: q(infNFSe, "DPS/infDPS") };
}

/** Texto em um contexto que pode faltar. */
export function t(el: Node | null, path: string): string | undefined {
  return el ? text(el, path) : undefined;
}

/** Primeiro caminho presente. */
export function first(el: Node | null, ...paths: string[]): string | undefined {
  for (const p of paths) {
    const v = t(el, p);
    if (v !== undefined) return v;
  }
  return undefined;
}

export const orDash = (v: string | undefined): string => v ?? DASH;

/** Texto livre truncado no limite da NT. */
export const txt = (v: string | undefined, max: number): string => truncate(orDash(v), max);

/** Descrição de domínio (código desconhecido → o próprio código), truncada. */
export function descricao(nome: DomainName, codigo: string | undefined, max: number): string {
  if (codigo === undefined) return DASH;
  return truncate(domain(nome, codigo) ?? codigo, max);
}

export const cents = (el: Node | null, path: string): bigint | undefined => toCents(t(el, path));
export const money = (el: Node | null, path: string): string => fmtMoney(cents(el, path));
export const pct = (el: Node | null, path: string): string => fmtPct(t(el, path));

/** Junta partes com " / "; se todas forem DASH, devolve DASH. */
export function juntar(partes: string[]): string {
  return partes.every((p) => p === DASH) ? DASH : partes.join(" / ");
}
