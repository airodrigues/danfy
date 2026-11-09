import { getTranslations, setRequestLocale } from "next-intl/server";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Link } from "../../../i18n/navigation";
import { temIndicioDeSessao } from "../../../server/identity/indicio-sessao";
import { ShellBar } from "../../../ui/public/ShellBar";
import { parseTheme, THEME_COOKIE } from "../../../ui/tokens";
import s from "./_home/home.module.css";

export default async function PublicLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Footer");
  const jar = await cookies();
  const tema = parseTheme(jar.get(THEME_COOKIE)?.value);
  const logado = temIndicioDeSessao(jar.getAll().map((c) => c.name));

  return (
    <>
      <ShellBar temaInicial={tema} logado={logado} />
      <main className={s.pagina}>{children}</main>
      <footer className={s.rodapePagina}>
        <nav className={s.linksRodape}>
          <Link href="/privacidade">{t("privacidade")}</Link>
          <Link href="/termos">{t("termos")}</Link>
          <Link href="/docs/api">{t("api")}</Link>
        </nav>
        <p>{t("nota")}</p>
      </footer>
    </>
  );
}
