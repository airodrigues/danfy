import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { routing } from "../../../../../i18n/routing";
import { comoUsuarioReal } from "../../../../../server/db/como-usuario";
import { obterDb, obterResolverSessao } from "../../../../../server/deps";
import { listarChaves } from "../../../../../server/identity/api-keys";
import { exigirSessao } from "../../../../../server/identity/guarda";
import { criarChaveApi, revogarChaveApi } from "./acoes";
import { Chaves } from "./Chaves";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Chaves" });
  return { title: `${t("titulo")} | Danfy`, robots: { index: false, follow: false } };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  // O layout não roda de novo em navegações suaves: a página resolve a sessão sozinha.
  const caminho = (await headers()).get("x-danfy-caminho") ?? `/${locale}/app/chaves`;
  const sessao = await exigirSessao(obterResolverSessao(), locale, caminho);
  const chaves = await comoUsuarioReal(obterDb(), sessao.userId, (db) => listarChaves(db, sessao.orgId));

  // Só metadados (nunca hash nem chave em claro) atravessam para o cliente.
  const itens = chaves.map((k) => ({
    id: k.id,
    nome: k.nome,
    prefixo: k.prefixo,
    criadoEm: k.criadoEm.toISOString(),
    ultimoUsoEm: k.ultimoUsoEm?.toISOString() ?? null,
    revogadaEm: k.revogadaEm?.toISOString() ?? null,
  }));
  return <Chaves itens={itens} locale={locale} criar={criarChaveApi} revogar={revogarChaveApi} />;
}
