import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { routing } from "../../../../../i18n/routing";
import { comoUsuarioReal } from "../../../../../server/db/como-usuario";
import { obterDb, obterResolverSessao } from "../../../../../server/deps";
import { organizations } from "../../../../../server/db/schema";
import { exigirSessao } from "../../../../../server/identity/guarda";
import { salvarConfiguracoes } from "./acoes";
import { Configuracoes } from "./Configuracoes";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Configuracoes" });
  return { title: `${t("titulo")} | Danfy`, robots: { index: false, follow: false } };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const caminho = (await headers()).get("x-danfy-caminho") ?? `/${locale}/app/configuracoes`;
  const sessao = await exigirSessao(obterResolverSessao(), locale, caminho);
  const [org] = await comoUsuarioReal(obterDb(), sessao.userId, (db) =>
    db
      .select({ nome: organizations.nome, canhoto: organizations.canhotoPadrao, idioma: organizations.idiomaPadrao })
      .from(organizations)
      .where(eq(organizations.id, sessao.orgId)),
  );
  if (!org) notFound();
  return (
    <Configuracoes
      inicial={{ nome: org.nome, canhotoPadrao: org.canhoto, idiomaPadrao: org.idioma === "en" ? "en" : "pt" }}
      salvar={salvarConfiguracoes}
    />
  );
}
