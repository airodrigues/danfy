// Módulo puro (sem banco): também é usado pelo cliente (filtros do histórico).

const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const DIA_MS = 86_400_000;

/** Intervalo personalizado máximo, em dias corridos (inclusive). */
export const MAX_DIAS_INTERVALO = 366;

/** AAAA-MM-DD de calendário real (rejeita 2026-02-31, mês 13 etc.) e ano plausível. */
export function dataValida(s: string): boolean {
  const m = DATA.exec(s);
  if (!m) return false;
  const [a, me, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a < 2000 || a > 2100) return false;
  const t = new Date(Date.UTC(a, me - 1, d));
  return t.getUTCFullYear() === a && t.getUTCMonth() === me - 1 && t.getUTCDate() === d;
}

/** `de` e `ate` válidos, `de <= ate` e no máximo 366 dias. */
export function intervaloValido(de: string, ate: string): boolean {
  if (!dataValida(de) || !dataValida(ate)) return false;
  const dias = (Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / DIA_MS + 1;
  return dias >= 1 && dias <= MAX_DIAS_INTERVALO;
}

const TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(?:([+-])(\d{2})(?::?(\d{2}))?|Z)?$/;

/** Texto de timestamptz como o Postgres devolve, com valores de calendário reais. */
export function timestampValido(s: string): boolean {
  const m = TIMESTAMP.exec(s);
  if (!m) return false;
  if (!dataValida(`${m[1]}-${m[2]}-${m[3]}`)) return false;
  if (Number(m[4]) > 23 || Number(m[5]) > 59 || Number(m[6]) > 59) return false;
  if (m[8] !== undefined && (Number(m[8]) > 14 || Number(m[9] ?? 0) > 59)) return false;
  return true;
}
