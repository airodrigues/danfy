const FUSO = "America/Sao_Paulo";

function tag(locale: string): string {
  return locale === "pt" ? "pt-BR" : "en";
}

export function formatarValor(centavos: number | null, locale: string): string {
  if (centavos === null) return "—";
  return new Intl.NumberFormat(tag(locale), { style: "currency", currency: "BRL" }).format(centavos / 100);
}

/** Data e hora de Brasília, independentemente do fuso do servidor ou do navegador. */
export function formatarDataHora(d: Date, locale: string): string {
  return new Intl.DateTimeFormat(tag(locale), { dateStyle: "short", timeStyle: "short", timeZone: FUSO }).format(d);
}

export function formatarData(d: Date, locale: string): string {
  return new Intl.DateTimeFormat(tag(locale), { dateStyle: "medium", timeZone: FUSO }).format(d);
}
