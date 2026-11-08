import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "../../../../../i18n/routing";
import { buscarOrganizacoes } from "../../../../../server/admin/organizacoes";
import { obterDb } from "../../../../../server/deps";
import { exigirAdminApp } from "../../../../../server/identity/guarda-admin-app";
import { salvarLimiteOrg } from "./acoes";
import { Organizacoes } from "./Organizacoes";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  await exigirAdminApp(locale);
  const bruto = (await searchParams)["q"];
  const q = typeof bruto === "string" ? bruto.slice(0, 100) : "";
  const orgs = await buscarOrganizacoes(obterDb(), q, new Date());
  return <Organizacoes q={q} orgs={orgs} salvar={salvarLimiteOrg.bind(null, locale)} />;
}
