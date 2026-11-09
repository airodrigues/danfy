import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { routing } from "../../../../../i18n/routing";
import { comoUsuarioReal } from "../../../../../server/db/como-usuario";
import { profiles } from "../../../../../server/db/schema";
import { obterDb, obterSenhaMin, temIdentidadeDeEmail } from "../../../../../server/deps";
import { exigirSessaoApp } from "../../../../../server/identity/guarda-app";
import { parseTheme, THEME_COOKIE } from "../../../../../ui/tokens";
import { alterarSenha, excluirMinhaConta, salvarPerfil } from "./acoes";
import { Perfil } from "./Perfil";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Perfil" });
  return { title: `${t("titulo")} | Danfy`, robots: { index: false, follow: false } };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const caminho = (await headers()).get("x-danfy-caminho") ?? `/${locale}/app/perfil`;
  const sessao = await exigirSessaoApp(locale, caminho);
  const [perfil] = await comoUsuarioReal(obterDb(), sessao.userId, (db) =>
    db.select({ nome: profiles.nome, idioma: profiles.idioma }).from(profiles).where(eq(profiles.userId, sessao.userId)),
  );
  const [podeAlterarSenha, tema] = [await temIdentidadeDeEmail(), parseTheme((await cookies()).get(THEME_COOKIE)?.value)];

  return (
    <Perfil
      email={sessao.email}
      inicial={{ nome: perfil?.nome ?? "", idioma: perfil?.idioma === "en" ? "en" : "pt" }}
      temaInicial={tema}
      podeAlterarSenha={podeAlterarSenha}
      senhaMin={obterSenhaMin()}
      salvar={salvarPerfil.bind(null, locale)}
      alterarSenha={alterarSenha}
      excluir={excluirMinhaConta.bind(null, locale)}
    />
  );
}
