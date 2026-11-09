"use client";

import "../../../../../ui/app/ui5-init";
import { Table } from "@ui5/webcomponents-react/Table";
import { TableCell } from "@ui5/webcomponents-react/TableCell";
import { TableHeaderCell } from "@ui5/webcomponents-react/TableHeaderCell";
import { TableHeaderRow } from "@ui5/webcomponents-react/TableHeaderRow";
import { TableRow } from "@ui5/webcomponents-react/TableRow";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { LinhaHistorico } from "../../../../../server/renders/queries";
import { Tag } from "../../../../../ui/public/Tag";
import { formatarDataHora, formatarValor } from "./formatar";
import s from "./historico.module.css";

/** Celular (<600px): a tabela vira lista de cards. Sem `matchMedia` (testes, SSR) vale a tabela. */
function useCelular(): boolean {
  const [celular, setCelular] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 599.98px)");
    const atualizar = () => setCelular(mq.matches);
    atualizar();
    mq.addEventListener("change", atualizar);
    return () => mq.removeEventListener("change", atualizar);
  }, []);
  return celular;
}

function StatusTag({ linha }: { linha: LinhaHistorico }) {
  const t = useTranslations("Historico");
  return linha.status === "erro" ? (
    <Tag tom="erro">{linha.codigoErro ?? t("status.erro")}</Tag>
  ) : linha.situacao === "cancelada" ? (
    <Tag tom="erro">{t("situacao.cancelada")}</Tag>
  ) : linha.situacao === "substituida" ? (
    <Tag tom="neutro">{t("situacao.substituida")}</Tag>
  ) : (
    <Tag tom="sucesso">{t("status.sucesso")}</Tag>
  );
}

export function Tabela({
  linhas,
  selecionadoId,
  onAbrir,
}: {
  linhas: LinhaHistorico[];
  selecionadoId: string | null;
  onAbrir: (id: string) => void;
}) {
  const t = useTranslations("Historico.tabela");
  const th = useTranslations("Historico");
  const locale = useLocale();
  const celular = useCelular();

  const botaoNumero = (l: LinhaHistorico) => (
    <button
      type="button"
      className={s.linkBotao}
      aria-label={t("abrir", { numero: l.numero ?? t("semNumero") })}
      aria-current={l.id === selecionadoId ? "true" : undefined}
      onClick={(e) => {
        e.stopPropagation();
        onAbrir(l.id);
      }}
    >
      {l.numero ?? t("semNumero")}
    </button>
  );

  if (celular) {
    return (
      <ul className={s.cards} aria-label={t("rotulo")}>
        {linhas.map((l) => (
          <li key={l.id} className={s.cardLinha} data-selecionado={l.id === selecionadoId}>
            <div className={s.cardTopo}>
              {botaoNumero(l)}
              <StatusTag linha={l} />
            </div>
            <div className={s.cardMeta}>
              {l.tomadorNome ? <span>{l.tomadorNome}</span> : null}
              <span>{formatarValor(l.valorLiquidoCentavos, locale)}</span>
              <span>{formatarDataHora(l.criadoEm, locale)}</span>
              <span>{th(`canal.${l.canal}`)}</span>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Table
      accessibleName={t("rotulo")}
      onRowClick={(e) => {
        const id = (e.detail.row as HTMLElement).dataset["id"];
        if (id) onAbrir(id);
      }}
      headerRow={
        <TableHeaderRow sticky>
          <TableHeaderCell minWidth="7rem">{t("numero")}</TableHeaderCell>
          <TableHeaderCell minWidth="12rem">{t("tomador")}</TableHeaderCell>
          <TableHeaderCell minWidth="8rem">{t("valor")}</TableHeaderCell>
          <TableHeaderCell minWidth="5rem">{t("canal")}</TableHeaderCell>
          <TableHeaderCell minWidth="9rem">{t("status")}</TableHeaderCell>
          <TableHeaderCell minWidth="9rem">{t("data")}</TableHeaderCell>
        </TableHeaderRow>
      }
    >
      {linhas.map((l) => (
        <TableRow key={l.id} rowKey={l.id} data-id={l.id} interactive navigated={l.id === selecionadoId}>
          <TableCell>{botaoNumero(l)}</TableCell>
          <TableCell>{l.tomadorNome ?? "—"}</TableCell>
          <TableCell>{formatarValor(l.valorLiquidoCentavos, locale)}</TableCell>
          <TableCell>{th(`canal.${l.canal}`)}</TableCell>
          <TableCell>
            <StatusTag linha={l} />
          </TableCell>
          <TableCell>{formatarDataHora(l.criadoEm, locale)}</TableCell>
        </TableRow>
      ))}
    </Table>
  );
}
