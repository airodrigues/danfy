import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { routing } from "../../../../i18n/routing";
import { sair } from "../../../../server/auth/acoes";
import { obterResolverSessao } from "../../../../server/deps";
import { exigirSessao } from "../../../../server/identity/guarda";
import { Ui5Provider } from "../../../../ui/app/Ui5Provider";
import { parseTheme, THEME_COOKIE } from "../../../../ui/tokens";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "App" });
  return { title: `${t("nav.historico")} | Danfy`, robots: { index: false, follow: false } };
}

export default async function AppLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  // A verificação é do servidor: o proxy só renova a sessão, quem barra é este layout.
  const caminho = (await headers()).get("x-danfy-caminho") ?? `/${locale}/app`;
  const sessao = await exigirSessao(obterResolverSessao(), locale, caminho);
  const tema = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <Ui5Provider
      locale={locale}
      email={sessao.email}
      temaInicial={tema}
      sair={sair.bind(null, locale)}
    >
      {children}
    </Ui5Provider>
  );
}
