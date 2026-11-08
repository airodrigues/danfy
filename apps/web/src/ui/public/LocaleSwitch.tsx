"use client";

import { useLocale, useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { Link, usePathname } from "../../i18n/navigation";
import type { Locale } from "../../i18n/routing";
import s from "./styles.module.css";

/** Troca pt/en mantendo a rota equivalente (pathname traduzido pelo next-intl). */
export function LocaleSwitch() {
  const t = useTranslations("Locale");
  const atual = useLocale() as Locale;
  const pathname = usePathname();
  // Rotas dinâmicas (ex.: /app/geracoes/[id]) precisam dos params para montar o href do outro idioma.
  const params = { ...useParams<Record<string, string | string[]>>() };
  delete params.locale;
  const outro: Locale = atual === "pt" ? "en" : "pt";
  return (
    <Link
      href={{ pathname, params } as never}
      locale={outro}
      hrefLang={outro}
      lang={outro}
      className={s.locale}
      aria-label={`${outro.toUpperCase()} - ${t(outro)}`}
    >
      {outro.toUpperCase()}
    </Link>
  );
}
