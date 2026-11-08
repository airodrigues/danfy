import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { REVISAO_JURIDICA_PENDENTE } from "../../../../config/site";
import { carregarLegal } from "../../../../content/legal";
import { lerSettingsPublicas } from "../../../../server/settings/publicas";
import { PaginaLegal } from "../../../../ui/public/PaginaLegal";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Legal" });
  const { titulo } = await carregarLegal("privacidade", locale === "en" ? "en" : "pt", { retencaoDias: 0, contato: "" });
  return { title: `${titulo} | Danfy`, description: t("privacidadeMeta") };
}

export default async function Privacidade({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [settings, t] = await Promise.all([lerSettingsPublicas(), getTranslations("Legal")]);
  const { titulo, blocos } = await carregarLegal("privacidade", locale === "en" ? "en" : "pt", {
    retencaoDias: settings.retencao_dias,
    contato: settings.contato_email,
  });
  return <PaginaLegal titulo={titulo} blocos={blocos} faixa={REVISAO_JURIDICA_PENDENTE ? t("rascunho") : null} />;
}
