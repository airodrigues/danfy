import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "../../../../../i18n/navigation";
import { routing } from "../../../../../i18n/routing";
import { listarAuditoria } from "../../../../../server/admin/auditoria";
import { obterDb } from "../../../../../server/deps";
import { exigirAdminApp } from "../../../../../server/identity/guarda-admin-app";
import { Card } from "../../../../../ui/public/Card";
import s from "../admin.module.css";

const mostrar = (v: unknown, padrao: string) => (v === null || v === undefined ? padrao : JSON.stringify(v));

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
  const t = await getTranslations("Admin.auditoria");
  const bruto = (await searchParams)["cursor"];
  const cursor = typeof bruto === "string" ? bruto : undefined;

  let pagina;
  try {
    pagina = await listarAuditoria(obterDb(), cursor ? { cursor } : {});
  } catch {
    // Cursor adulterado: volta ao início em vez de quebrar a tela.
    pagina = await listarAuditoria(obterDb());
  }
  const quando = new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "en-GB", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "medium",
  });

  return (
    <>
      <h1 className={s.titulo}>{t("titulo")}</h1>
      <Card>
        {pagina.itens.length === 0 ? (
          <p className={s.mudo}>{t("vazio")}</p>
        ) : (
          <div className={s.tabelaRolavel}>
            <table className={s.tabela}>
              <thead>
                <tr>
                  <th scope="col">{t("quando")}</th>
                  <th scope="col">{t("alvo")}</th>
                  <th scope="col">{t("chave")}</th>
                  <th scope="col">{t("de")}</th>
                  <th scope="col">{t("para")}</th>
                  <th scope="col">{t("quem")}</th>
                </tr>
              </thead>
              <tbody>
                {pagina.itens.map((i) => (
                  <tr key={i.id}>
                    <td>{quando.format(i.alteradoEm)}</td>
                    <td>{i.alvo ?? t("global")}</td>
                    <td className={s.mono}>{i.chave}</td>
                    <td className={s.mono}>{mostrar(i.valorDe, t("padrao"))}</td>
                    <td className={s.mono}>{mostrar(i.valorPara, "—")}</td>
                    <td>{i.quem}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pagina.proximo ? (
          <p className={s.paginacao}>
            <Link href={{ pathname: "/admin/auditoria", query: { cursor: pagina.proximo } }}>{t("proxima")}</Link>
          </p>
        ) : null}
      </Card>
    </>
  );
}
