import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { routing } from "../../../../../i18n/routing";
import { obterSupabaseMfa } from "../../../../../server/deps";
import { exigirAdminApp } from "../../../../../server/identity/guarda-admin-app";
import { estadoMfa } from "../../../../../server/identity/mfa";
import { iniciarCadastroMfa, verificarMfa } from "./acoes";
import { Mfa } from "./Mfa";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const sessao = await exigirAdminApp(locale, { permitirAal1: true });
  if (sessao.aal === "aal2") redirect(`/${locale}/admin`);
  const estado = await estadoMfa(await obterSupabaseMfa());
  return (
    <Mfa
      locale={locale}
      estado={estado}
      iniciar={iniciarCadastroMfa.bind(null, locale)}
      verificar={verificarMfa.bind(null, locale)}
    />
  );
}
