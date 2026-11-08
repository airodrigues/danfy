import "../../ui/tokens/tokens.css";
import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { routing } from "../../i18n/routing";
import { obterSiteUrl } from "../../server/deps";
import { AnalyticsSeguro } from "../../ui/AnalyticsSeguro";
import { ContaCriada } from "../../ui/public/ContaCriada";
import { parseTheme, THEME_COOKIE } from "../../ui/tokens";

// Resolve "system" antes da pintura para evitar piscada.
// O <script> leva o nonce da CSP (cabeçalho x-nonce, definido no proxy).
const SCRIPT_TEMA = `(function(){try{var d=document.documentElement;if(d.getAttribute("data-theme"))return;d.setAttribute("data-theme",window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")}catch(e){}})()`;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return { metadataBase: new URL(obterSiteUrl()), title: t("title"), description: t("description") };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const tema = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      lang={locale}
      data-theme={tema === "system" ? undefined : tema}
      suppressHydrationWarning
    >
      <head>
        {tema === "system" && (
          <script {...(nonce ? { nonce } : {})} dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
        )}
      </head>
      <body>
        <NextIntlClientProvider>
          {children}
          <ContaCriada />
          <AnalyticsSeguro />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
