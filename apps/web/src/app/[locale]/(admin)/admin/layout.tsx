import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { routing } from "../../../../i18n/routing";
import { sair } from "../../../../server/auth/acoes";
import { exigirAdminApp } from "../../../../server/identity/guarda-admin-app";
import { Ui5Provider } from "../../../../ui/app/Ui5Provider";
import { parseTheme, THEME_COOKIE } from "../../../../ui/tokens";
import { AdminNav } from "./AdminNav";
import s from "./admin.module.css";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Admin" });
  return { title: `${t("titulo")} | Danfy`, robots: { index: false, follow: false } };
}

export default async function AdminLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  // Aqui basta barrar quem não é admin (404): a página de MFA precisa abrir com aal1. Cada página e
  // cada Server Action repete a guarda estrita (aal2), porque o layout não reexecuta em navegação suave.
  const sessao = await exigirAdminApp(locale, { permitirAal1: true });
  const tema = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <Ui5Provider locale={locale} email={sessao.email} isAdmin temaInicial={tema} sair={sair.bind(null, locale)}>
      <AdminNav />
      <div className={s.pagina}>{children}</div>
    </Ui5Provider>
  );
}
