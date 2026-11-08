"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { rastrear } from "../../../../../ui/analytics";
import { Button } from "../../../../../ui/public/Button";
import { Card } from "../../../../../ui/public/Card";
import { Dropzone } from "../../../../../ui/public/Dropzone";
import {
  chaveDicaErro,
  enviarParaGeracao,
  type Cota,
  type ErroGeracao,
  type MetaGeracao,
} from "../../../../../ui/public/gerar-danfse";
import { Tag } from "../../../../../ui/public/Tag";
import s from "./historico.module.css";

export interface GeracaoConcluida {
  meta: MetaGeracao;
  cota: Cota | null;
}

/** Área de envio compacta: mesmo fluxo do conversor da home, sem Turnstile (a pessoa já está logada). */
export function AreaEnvio({
  maxBytes,
  canhotoPadrao,
  onGerado,
  onFalha,
  onPrecisoDeMais,
  pedidoRotulo,
}: {
  maxBytes: number;
  canhotoPadrao: boolean;
  onGerado: (g: GeracaoConcluida) => void;
  /** Falha do servidor: a linha de erro foi gravada no histórico, vale recarregar a lista. */
  onFalha?: (() => void) | undefined;
  onPrecisoDeMais?: (() => void) | undefined;
  pedidoRotulo?: string | undefined;
}) {
  const t = useTranslations("Conversor");
  const th = useTranslations("Historico");
  const te = useTranslations("erros");
  const locale = useLocale();
  const situacaoId = useId();
  const [nota, setNota] = useState<File | null>(null);
  const [evento, setEvento] = useState<File | null>(null);
  const [situacao, setSituacao] = useState("normal");
  const [canhoto, setCanhoto] = useState(canhotoPadrao);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<ErroGeracao | null>(null);

  const tamanhoMax = `${+(maxBytes / (1024 * 1024)).toFixed(1)} MB`;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!nota || enviando) return;
    setEnviando(true);
    setErro(null);
    const r = await enviarParaGeracao({ nota, evento, situacao, canhoto, locale });
    setEnviando(false);
    if (!r.ok) {
      setErro(r.erro);
      onFalha?.();
      return;
    }
    setNota(null);
    setEvento(null);
    rastrear("pdf_gerado", { canal: "web" });
    onGerado({ meta: r.meta, cota: r.cota });
  }

  const chaveDica = erro ? chaveDicaErro(erro, (k) => te.has(k)) : undefined;

  return (
    <Card titulo={th("envio.titulo")}>
      <form className={s.envio} onSubmit={enviar} aria-label={th("envio.titulo")}>
        <Dropzone
          compacta
          onArquivo={setNota}
          maxBytes={maxBytes}
          desabilitado={enviando}
          rotulo={t("dropRotulo")}
          dica={t("dropDica", { max: tamanhoMax })}
        />
        {nota ? (
          <p className={s.arquivo}>
            <span>
              {t("arquivoNota")}: <strong>{nota.name}</strong>
            </span>
            <button type="button" className={s.linkBotao} onClick={() => setNota(null)}>
              {t("remover")}
            </button>
          </p>
        ) : null}

        <details className={s.opcoes}>
          <summary>{th("envio.maisOpcoes")}</summary>
          <div className={s.opcoesCorpo}>
            <Dropzone
              compacta
              onArquivo={setEvento}
              maxBytes={maxBytes}
              desabilitado={enviando}
              rotulo={t("eventoRotulo")}
              dica={t("eventoDica")}
            />
            {evento ? (
              <p className={s.arquivo}>
                <span>
                  {t("arquivoEvento")}: <strong>{evento.name}</strong>
                </span>
                <button type="button" className={s.linkBotao} onClick={() => setEvento(null)}>
                  {t("remover")}
                </button>
              </p>
            ) : (
              <div className={s.campo}>
                <label htmlFor={situacaoId}>{t("situacao")}</label>
                <select
                  id={situacaoId}
                  value={situacao}
                  disabled={enviando}
                  onChange={(e) => setSituacao(e.target.value)}
                >
                  <option value="normal">{t("situacaoNormal")}</option>
                  <option value="cancelada">{t("situacaoCancelada")}</option>
                  <option value="substituida">{t("situacaoSubstituida")}</option>
                </select>
              </div>
            )}
          </div>
        </details>

        <div className={s.envioRodape}>
          <label className={s.campo}>
            <input
              type="checkbox"
              checked={canhoto}
              disabled={enviando}
              onChange={(e) => setCanhoto(e.target.checked)}
            />
            {t("canhoto")}
          </label>
          <Button type="submit" disabled={!nota || enviando}>
            {enviando ? t("gerando") : t("gerar")}
          </Button>
        </div>

        {erro ? (
          <div role="alert" className={s.erro}>
            <Tag tom="erro">{erro.codigo}</Tag>
            {erro.mensagem ? <p className={s.erroMsg}>{erro.mensagem}</p> : null}
            {chaveDica ? <p className={s.erroDica}>{te(`${chaveDica}.dica`)}</p> : null}
            {erro.requestId ? <p className={s.erroDica}>{th("envio.requestId", { id: erro.requestId })}</p> : null}
            {erro.codigo === "LIMITE_EXCEDIDO" ? (
              pedidoRotulo ? (
                <p className={s.pedidoEnviado}>{pedidoRotulo}</p>
              ) : (
                <button type="button" className={s.linkBotao} onClick={() => onPrecisoDeMais?.()}>
                  {th("uso.precisoDeMais")}
                </button>
              )
            ) : null}
          </div>
        ) : null}
      </form>
    </Card>
  );
}
