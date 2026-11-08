"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "../../i18n/navigation";
import type { Locale } from "../../i18n/routing";
import s from "./styles.module.css";

/** Troca pt/en mantendo a rota equivalente (pathname traduzido pelo next-intl). */
export function LocaleSwitch() {
  const t = useTranslations("Locale");
  const atual = useLocale() as Locale;
  const pathname = usePathname();
  const outro: Locale = atual === "pt" ? "en" : "pt";
  return (
    <Link
      href={pathname as never}
      locale={outro}
      hrefLang={outro}
      lang={outro}
      className={s.locale}
      aria-label={t(outro)}
    >
      {outro.toUpperCase()}
    </Link>
  );
}
