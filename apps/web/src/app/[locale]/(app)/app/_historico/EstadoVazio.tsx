"use client";

import { useTranslations } from "next-intl";
import { Card } from "../../../../../ui/public/Card";
import s from "./historico.module.css";

/** Primeira visita (sem nenhuma geração): os três passos. */
export function EstadoVazio() {
  const t = useTranslations("Historico.vazio");
  return (
    <Card>
      <h2 className={s.vazioTitulo}>{t("titulo")}</h2>
      <ol className={s.passos}>
        <li>{t("p1")}</li>
        <li>{t("p2")}</li>
        <li>{t("p3")}</li>
      </ol>
    </Card>
  );
}
