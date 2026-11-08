import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "../../../../../i18n/routing";
import { obterDb } from "../../../../../server/deps";
import { exigirAdminApp } from "../../../../../server/identity/guarda-admin-app";
import { FAIXAS, lerSettings } from "../../../../../server/settings";
import { salvarLimites } from "./acoes";
import { Limites } from "./Limites";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  await exigirAdminApp(locale);
  return <Limites atuais={await lerSettings(obterDb())} faixas={FAIXAS} salvar={salvarLimites.bind(null, locale)} />;
}
