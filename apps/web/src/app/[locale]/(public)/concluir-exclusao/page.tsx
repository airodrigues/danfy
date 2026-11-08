import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { routing } from "../../../../i18n/routing";
import { obterDb, obterUsuarioAuth } from "../../../../server/deps";
import { usuarioSemVinculo } from "../../../../server/account";
import { excluirMinhaConta } from "../../(app)/app/perfil/acoes";
import { ConcluirExclusao } from "./ConcluirExclusao";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Concluir" });
  return { title: `${t("titulo")} | Danfy`, robots: { index: false, follow: false } };
}

/** Exclusão de conta interrompida: o usuário do Auth sobrou sem organização e conclui a exclusão aqui. */
export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const usuario = await obterUsuarioAuth();
  if (!usuario) redirect(`/${locale}/${locale === "en" ? "sign-in" : "entrar"}`);
  // Tem organização: nada a concluir.
  if (!(await usuarioSemVinculo(obterDb(), usuario.id))) redirect(`/${locale}/app`);
  return <ConcluirExclusao email={usuario.email} excluir={excluirMinhaConta.bind(null, locale)} />;
}
