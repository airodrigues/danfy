import { text } from "../xml/query.js";
import { DASH } from "./money.js";

const digits = (s: string) => s.replace(/\D/g, "");

export function fmtCnpj(s: string): string {
  const d = digits(s);
  if (d.length !== 14) return s;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

export function fmtCpf(s: string): string {
  const d = digits(s);
  if (d.length !== 11) return s;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** CEP no formato da NT-008 (item 2.4.5): "nn.nnn-nnn". */
export function fmtCep(s: string): string {
  const d = digits(s);
  if (d.length !== 8) return s;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}-${d.slice(5)}`;
}

/** CNPJ, CPF ou NIF (nessa ordem); cNaoNIF ou ausente → DASH. */
export function fmtDoc(el: Element | null): string {
  if (!el) return DASH;
  const cnpj = text(el, "CNPJ");
  if (cnpj) return fmtCnpj(cnpj);
  const cpf = text(el, "CPF");
  if (cpf) return fmtCpf(cpf);
  const nif = text(el, "NIF");
  if (nif) return nif;
  return DASH;
}

const fallback = (s: string | undefined) => (s?.trim() ? s.trim() : DASH);

/** Data "AAAA-MM-DD" → "DD/MM/AAAA" (sem Date, sem fuso). */
export function fmtDate(s: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s?.trim() ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : fallback(s);
}

/** "AAAA-MM-DDThh:mm:ss[offset]" → "DD/MM/AAAA hh:mm:ss" no horário de parede do XML. */
export function fmtDateTime(s: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(s?.trim() ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}:${m[6]}` : fallback(s);
}

export function truncate(s: string, max: number): string {
  if (s === DASH || s.length <= max) return s;
  return `${s.slice(0, max - 3)}...`;
}
