import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Link } from "../../../../../../i18n/navigation";
import { routing } from "../../../../../../i18n/routing";
import { comoUsuarioReal } from "../../../../../../server/db/como-usuario";
import { obterDb, obterResolverSessao } from "../../../../../../server/deps";
import { exigirSessao } from "../../../../../../server/identity/guarda";
import { obterRender } from "../../../../../../server/renders/queries";
import { Card } from "../../../../../../ui/public/Card";
import { DetalheConteudo } from "../../_historico/PainelDetalhe";
import s from "../../_historico/historico.module.css";

export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("Historico");

  // Sessão própria: o layout não revalida em navegações suaves.
  const caminho = (await headers()).get("x-danfy-caminho") ?? `/${locale}/app/geracoes/${id}`;
  const sessao = await exigirSessao(obterResolverSessao(), locale, caminho);
  const detalhe = await comoUsuarioReal(obterDb(), sessao.userId, (db) =>
    obterRender(db, id, new Date(), sessao.orgId),
  );
  // Inexistente, de outra organização ou expirada: o mesmo 404 (não revela a existência).
  if (!detalhe) notFound();

  const numero = detalhe.numero ?? t("tabela.semNumero");
  return (
    <div className={s.paginaDetalhe}>
      <Link href="/app" className={s.voltar}>
        ← {t("detalhe.voltar")}
      </Link>
      <Card>
        <h1 style={{ margin: "0 0 var(--dfy-space-3)", fontSize: "1.25rem" }}>{t("painel.titulo", { numero })}</h1>
        <DetalheConteudo detalhe={detalhe} />
      </Card>
    </div>
  );
}
