import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "../../../../i18n/routing";
import { estatisticas } from "../../../../server/admin/stats";
import { obterDb } from "../../../../server/deps";
import { exigirAdminApp } from "../../../../server/identity/guarda-admin-app";
import { VisaoGeral } from "./VisaoGeral";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Guarda estrita (aal2) antes de qualquer leitura com a service role.
  await exigirAdminApp(locale);
  return <VisaoGeral dados={await estatisticas(obterDb(), new Date())} />;
}
