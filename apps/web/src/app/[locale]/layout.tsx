import "../../ui/tokens/tokens.css";
import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { routing } from "../../i18n/routing";
import { obterSiteUrl } from "../../server/deps";
import { ContaCriada } from "../../ui/public/ContaCriada";
import { parseTheme, THEME_COOKIE } from "../../ui/tokens";

// Resolve "system" antes da pintura para evitar piscada.
// R1: sem nonce nesta tarefa; a Tarefa 21 adiciona o nonce quando a CSP chegar.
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

  return (
    <html
      lang={locale}
      data-theme={tema === "system" ? undefined : tema}
      suppressHydrationWarning
    >
      <head>
        {tema === "system" && <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />}
      </head>
      <body>
        <NextIntlClientProvider>
          {children}
          <ContaCriada />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
