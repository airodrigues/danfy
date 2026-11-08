import { getTranslations } from "next-intl/server";
import { Link } from "../../i18n/navigation";
import s from "../../ui/public/pagina-erro.module.css";

export default async function NotFound() {
  const t = await getTranslations("NotFound");
  return (
    <main className={s.pagina}>
      <p className={s.marca}>Danfy</p>
      <p className={s.codigo}>404</p>
      <h1 className={s.titulo}>{t("titulo")}</h1>
      <p className={s.texto}>{t("texto")}</p>
      <Link href="/" className={s.link}>
        {t("voltar")}
      </Link>
    </main>
  );
}
