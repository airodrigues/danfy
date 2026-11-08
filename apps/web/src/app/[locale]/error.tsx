"use client";

import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import s from "../../ui/public/pagina-erro.module.css";

export default function ErroPagina({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("Erro");
  return (
    <main className={s.pagina}>
      <p className={s.marca}>Danfy</p>
      <h1 className={s.titulo}>{t("titulo")}</h1>
      <p className={s.texto}>{t("texto")}</p>
      {error.digest ? (
        <p className={s.referencia}>
          {t("referencia")}: <code>{error.digest}</code>
        </p>
      ) : null}
      <div className={s.acoes}>
        <button type="button" className={s.link} onClick={reset}>
          {t("tentar")}
        </button>
        <Link href="/" className={s.link}>
          {t("voltar")}
        </Link>
      </div>
    </main>
  );
}
