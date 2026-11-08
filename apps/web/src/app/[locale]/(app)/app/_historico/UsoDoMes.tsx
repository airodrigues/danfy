"use client";

import { useTranslations } from "next-intl";
import { Card } from "../../../../../ui/public/Card";
import s from "./historico.module.css";

/** Cartão "Uso do mês". Com pedido aberto, o link vira o aviso "Pedido enviado em dd/mm". */
export function UsoDoMes({
  usado,
  limite,
  onPrecisoDeMais,
  pedidoRotulo,
}: {
  usado: number;
  limite: number;
  onPrecisoDeMais?: (() => void) | undefined;
  pedidoRotulo?: string | undefined;
}) {
  const t = useTranslations("Historico.uso");
  const pct = limite > 0 ? Math.min(100, Math.round((usado / limite) * 100)) : 100;
  const alerta = pct >= 90;
  return (
    <Card titulo={t("titulo")}>
      <p className={s.usoTexto}>{t("texto", { usado, limite })}</p>
      <div
        role="progressbar"
        aria-label={t("barra")}
        aria-valuemin={0}
        aria-valuemax={limite}
        aria-valuenow={usado}
        className={s.barra}
      >
        <div className={s.barraPreench} data-alerta={alerta} style={{ width: `${pct}%` }} />
      </div>
      {pedidoRotulo ? (
        <p className={s.pedidoEnviado}>{pedidoRotulo}</p>
      ) : (
        <button type="button" className={s.linkBotao} onClick={() => onPrecisoDeMais?.()}>
          {t("precisoDeMais")}
        </button>
      )}
    </Card>
  );
}
