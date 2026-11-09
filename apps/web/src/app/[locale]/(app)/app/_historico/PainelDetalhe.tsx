"use client";

import { Download, Maximize2, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "../../../../../i18n/navigation";
import type { DetalheRender, LinhaHistorico } from "../../../../../server/renders/queries";
import { ButtonAnchor } from "../../../../../ui/public/Button";
import { PdfPreview } from "../../../../../ui/public/PdfPreview";
import { Tag } from "../../../../../ui/public/Tag";
import { formatarDataHora, formatarValor } from "./formatar";
import s from "./historico.module.css";

export function urlPdf(id: string): string {
  return `/api/web/pdf/${id}`;
}

function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <>
      <dt>{rotulo}</dt>
      <dd>{children}</dd>
    </>
  );
}

/**
 * Conteúdo do detalhe de uma geração (metadados, selo, expiração, prévia e download). Usado no painel
 * lateral e na página em tela cheia.
 */
export function DetalheConteudo({ detalhe }: { detalhe: DetalheRender }) {
  const t = useTranslations("Historico");
  const tr = useTranslations("Resultado");
  const te = useTranslations("erros");
  const locale = useLocale();
  const numero = detalhe.numero ?? t("tabela.semNumero");
  const erro = detalhe.status === "erro";
  const chaveDica = detalhe.codigoErro
    ? [detalhe.codigoErro, "ERRO_INTERNO"].find((k) => te.has(`${k}.dica`))
    : undefined;

  return (
    <div className={s.detalhe}>
      <div className={s.linhaTags}>
        {erro ? (
          <Tag tom="erro">{detalhe.codigoErro ?? t("status.erro")}</Tag>
        ) : (
          <Tag tom="sucesso">✓ {tr("assinatura")}</Tag>
        )}
        {detalhe.tpAmb === 2 ? <Tag tom="info">{tr("homologacao")}</Tag> : null}
        {detalhe.situacao === "cancelada" ? <Tag tom="erro">{t("situacao.cancelada")}</Tag> : null}
        {detalhe.situacao === "substituida" ? <Tag tom="neutro">{t("situacao.substituida")}</Tag> : null}
      </div>

      {erro ? (
        <div role="note" className={s.erro}>
          <strong>{t("painel.erroTitulo")}</strong>
          {chaveDica ? <p className={s.erroDica}>{te(`${chaveDica}.dica`)}</p> : null}
          {detalhe.requestId ? <p className={s.erroDica}>{t("envio.requestId", { id: detalhe.requestId })}</p> : null}
        </div>
      ) : null}

      <dl className={s.meta}>
        {detalhe.chave ? <Campo rotulo={t("painel.chave")}><span className={s.mono}>{detalhe.chave}</span></Campo> : null}
        {detalhe.prestadorNome ? <Campo rotulo={t("painel.prestador")}>{detalhe.prestadorNome}</Campo> : null}
        {detalhe.tomadorNome ? <Campo rotulo={t("painel.tomador")}>{detalhe.tomadorNome}</Campo> : null}
        <Campo rotulo={t("painel.valor")}>{formatarValor(detalhe.valorLiquidoCentavos, locale)}</Campo>
        {detalhe.competencia ? <Campo rotulo={t("painel.competencia")}>{detalhe.competencia}</Campo> : null}
        <Campo rotulo={t("painel.canal")}>{t(`canal.${detalhe.canal}`)}</Campo>
        <Campo rotulo={t("painel.geradoEm")}>{formatarDataHora(detalhe.criadoEm, locale)}</Campo>
        <Campo rotulo={t("painel.expiraEm")}>{formatarDataHora(detalhe.expiraEm, locale)}</Campo>
      </dl>

      {detalhe.temPdf ? (
        <>
          <PdfPreview key={detalhe.id} fonte={urlPdf(detalhe.id)} titulo={t("painel.previa", { numero })} />
          <div className={s.acoesDetalhe}>
            <ButtonAnchor href={urlPdf(detalhe.id)} target="_blank" rel="noopener">
              <Download size={16} aria-hidden="true" /> {t("painel.baixar")}
            </ButtonAnchor>
          </div>
        </>
      ) : erro ? null : (
        <p className={s.mudo}>{t("painel.semPdf")}</p>
      )}
      {!erro && detalhe.requestId ? (
        <p className={`${s.mudo} ${s.discreto}`}>{t("envio.requestId", { id: detalhe.requestId })}</p>
      ) : null}
    </div>
  );
}

/**
 * Painel lateral (coluna do meio do FlexibleColumnLayout). O título sai da linha já listada; os metadados
 * completos vêm de `carregar` (Server Action que lê como o usuário, com RLS).
 */
export function PainelDetalhe({
  linha,
  carregar,
  onFechar,
}: {
  linha: LinhaHistorico;
  carregar: (id: string) => Promise<DetalheRender | null>;
  onFechar: () => void;
}) {
  const t = useTranslations("Historico");
  const [estado, setEstado] = useState<
    { tipo: "carregando" } | { tipo: "pronto"; detalhe: DetalheRender } | { tipo: "falhou" }
  >({ tipo: "carregando" });

  useEffect(() => {
    let cancelado = false;
    setEstado({ tipo: "carregando" });
    carregar(linha.id).then(
      (d) => {
        if (!cancelado) setEstado(d ? { tipo: "pronto", detalhe: d } : { tipo: "falhou" });
      },
      () => {
        if (!cancelado) setEstado({ tipo: "falhou" });
      },
    );
    return () => {
      cancelado = true;
    };
  }, [linha.id, carregar]);

  const numero = linha.numero ?? t("tabela.semNumero");
  return (
    <aside className={s.painel} aria-label={t("painel.rotulo")}>
      <header className={s.painelTopo}>
        <h2 className={s.painelTitulo}>{t("painel.titulo", { numero })}</h2>
        <Link
          href={{ pathname: "/app/geracoes/[id]", params: { id: linha.id } }}
          className={s.iconeBotao}
          aria-label={t("painel.expandir")}
          title={t("painel.expandir")}
        >
          <Maximize2 size={18} aria-hidden="true" />
        </Link>
        <button type="button" className={s.iconeBotao} aria-label={t("painel.fechar")} title={t("painel.fechar")} onClick={onFechar}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      {estado.tipo === "carregando" ? (
        <p role="status" className={s.mudo}>
          {t("painel.carregando")}
        </p>
      ) : null}
      {estado.tipo === "falhou" ? (
        <p role="alert" className={s.mudo}>
          {t("painel.falhou")}
        </p>
      ) : null}
      {estado.tipo === "pronto" ? <DetalheConteudo detalhe={estado.detalhe} /> : null}
    </aside>
  );
}
