export const DASH = "-";

const MONEY_RE = /^(-)?(\d+)(?:\.(\d+))?$/;

/** Converte decimal textual em centavos (bigint), sem Number. Mais de 2 casas: arredonda meio para cima (em módulo). */
export function toCents(v: string | undefined): bigint | undefined {
  const s = v?.trim();
  if (!s) return undefined;
  const m = MONEY_RE.exec(s);
  if (!m) throw new Error("valor monetário inválido");
  const frac = m[3] ?? "";
  let cents = BigInt(m[2] + frac.slice(0, 2).padEnd(2, "0"));
  if (frac.length > 2 && frac.charCodeAt(2) >= 53) cents += 1n;
  return m[1] ? -cents : cents;
}

export function sumCents(...v: (bigint | undefined)[]): bigint | undefined {
  let acc: bigint | undefined;
  for (const x of v) if (x !== undefined) acc = (acc ?? 0n) + x;
  return acc;
}

export function fmtMoney(c: bigint | undefined): string {
  if (c === undefined) return DASH;
  const neg = c < 0n;
  const abs = neg ? -c : c;
  const reais = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const cents = (abs % 100n).toString().padStart(2, "0");
  return `${neg ? "-" : ""}R$ ${reais},${cents}`;
}

/** Percentual decimal textual → "2,50%" (2 a 4 casas; arredonda meio para cima em 4). */
export function fmtPct(v: string | undefined): string {
  const s = v?.trim();
  if (!s) return DASH;
  const m = /^(\d+)(?:\.(\d+))?$/.exec(s);
  if (!m) return s;
  const frac = m[2] ?? "";
  let scaled = BigInt(m[1] + frac.slice(0, 4).padEnd(4, "0"));
  if (frac.length > 4 && frac.charCodeAt(4) >= 53) scaled += 1n;
  const int = (scaled / 10000n).toString();
  let dec = (scaled % 10000n).toString().padStart(4, "0");
  while (dec.length > 2 && dec.endsWith("0")) dec = dec.slice(0, -1);
  return `${int},${dec}%`;
}
