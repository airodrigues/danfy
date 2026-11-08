import type { Locale } from "@danfy/core";

// Qualquer pt* vence; outro idioma informado vira en; ausente usa o padrão.
export function negociarLocale(acceptLanguage: string | null, padrao: Locale = "pt"): Locale {
  if (!acceptLanguage || acceptLanguage.trim() === "") return padrao;
  return /(^|[\s,])pt(-|;|,|$)/i.test(acceptLanguage.trim()) ? "pt" : "en";
}
