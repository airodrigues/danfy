import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cadastrar, novaSenha, recuperar } from "../../../../server/auth/acoes";
import { obterSenhaMin, obterSupabasePublico, obterTurnstileSiteKey } from "../../../../server/deps";
import { irParaAppSeLogado } from "../../../../server/identity/ja-logado";
import { AuthForm } from "../../../../ui/public/AuthForm";
import s from "../../../../ui/public/auth.module.css";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Auth" });
  return { title: `${t("titulo.cadastro")} | Danfy`, description: t("meta.cadastro"), robots: { index: false } };
}

export default async function Page({ params }: Props) {
  const { locale: l } = await params;
  setRequestLocale(l);
  const locale = l === "en" ? "en" : "pt";
  await irParaAppSeLogado(locale);
  return (
    <div className={s.caixa}>
      <AuthForm
        modo="cadastro"
        locale={locale}
        siteKey={obterTurnstileSiteKey()}
        supabase={obterSupabasePublico()}
        senhaMin={obterSenhaMin()}
        acoes={{ cadastrar, recuperar, novaSenha }}
      />
    </div>
  );
}
