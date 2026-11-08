"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState, type FormEvent } from "react";
import { Link } from "../../../../i18n/navigation";
import { rastrear } from "../../../../ui/analytics";
import { Button } from "../../../../ui/public/Button";
import { Card } from "../../../../ui/public/Card";
import { Dropzone } from "../../../../ui/public/Dropzone";
import { chaveDicaErro, enviarParaGeracao, type Cota, type ErroGeracao } from "../../../../ui/public/gerar-danfse";
import { Tag } from "../../../../ui/public/Tag";
import { Turnstile, type TurnstileHandle } from "../../../../ui/public/Turnstile";
import s from "./home.module.css";
import { Resultado, type MetaResultado } from "./Resultado";

type ErroUi = ErroGeracao;

type Estado =
  | { tipo: "inicial" }
  | { tipo: "enviando" }
  | { tipo: "resultado"; pdf: Uint8Array; meta: MetaResultado }
  | { tipo: "erro"; erro: ErroUi };

export function Conversor({
  maxBytes,
  siteKey,
  onResultado,
}: {
  maxBytes: number;
  siteKey?: string;
  onResultado?: (temResultado: boolean) => void;
}) {
  const t = useTranslations("Conversor");
  const te = useTranslations("erros");
  const locale = useLocale();
  const turnstile = useRef<TurnstileHandle>(null);
  const situacaoId = useId();
  const [estado, setEstado] = useState<Estado>({ tipo: "inicial" });
  const [nota, setNota] = useState<File | null>(null);
  const [evento, setEvento] = useState<File | null>(null);
  const [situacao, setSituacao] = useState("normal");
  const [canhoto, setCanhoto] = useState(false);
  const [cota, setCota] = useState<Cota | null>(null);

  const enviando = estado.tipo === "enviando";
  const contador = cota
    ? t("contador", { usadas: Math.max(0, cota.limite - cota.restante), limite: cota.limite })
    : null;
  const tamanhoMax = `${+(maxBytes / (1024 * 1024)).toFixed(1)} MB`;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!nota || enviando) return;
    setEstado({ tipo: "enviando" });
    // Sem token o servidor responde 401 TURNSTILE, que a tela mostra normalmente.
    const turnstileToken = turnstile.current
      ? await turnstile.current.obterToken().catch(() => undefined)
      : undefined;
    const r = await enviarParaGeracao({ nota, evento, situacao, canhoto, locale, turnstileToken });
    if (r.cota) setCota(r.cota);
    if (!r.ok) {
      setEstado({ tipo: "erro", erro: r.erro });
      return;
    }
    setNota(null);
    setEvento(null);
    setEstado({ tipo: "resultado", pdf: r.pdf, meta: r.meta });
    onResultado?.(true);
    rastrear("pdf_gerado", { canal: "anonimo" });
  }

  function gerarOutro() {
    setEstado({ tipo: "inicial" });
    onResultado?.(false);
  }

  if (estado.tipo === "resultado") {
    return (
      <Card>
        <Resultado pdf={estado.pdf} meta={estado.meta} contador={contador} onOutro={gerarOutro} />
      </Card>
    );
  }

  const erro = estado.tipo === "erro" ? estado.erro : null;
  const chaveDica = erro ? chaveDicaErro(erro, (k) => te.has(k)) : undefined;

  return (
    <Card>
      <form className={s.form} onSubmit={enviar} aria-label={t("titulo")}>
        <Dropzone
          onArquivo={setNota}
          maxBytes={maxBytes}
          desabilitado={enviando}
          rotulo={t("dropRotulo")}
          dica={t("dropDica", { max: tamanhoMax })}
        />
        {nota ? <Arquivo rotulo={t("arquivoNota")} arquivo={nota} remover={t("remover")} onRemover={() => setNota(null)} /> : null}

        <Dropzone
          compacta
          onArquivo={setEvento}
          maxBytes={maxBytes}
          desabilitado={enviando}
          rotulo={t("eventoRotulo")}
          dica={t("eventoDica")}
        />
        {evento ? (
          <Arquivo rotulo={t("arquivoEvento")} arquivo={evento} remover={t("remover")} onRemover={() => setEvento(null)} />
        ) : null}

        <div className={s.opcoes}>
          {!evento ? (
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
          ) : null}
          <label className={s.campo}>
            <input
              type="checkbox"
              checked={canhoto}
              disabled={enviando}
              onChange={(e) => setCanhoto(e.target.checked)}
            />
            {t("canhoto")}
          </label>
        </div>

        {erro ? (
          <div role="alert" className={s.erro}>
            <Tag tom="erro">{erro.codigo}</Tag>
            {erro.mensagem ? <p className={s.erroMsg}>{erro.mensagem}</p> : null}
            {chaveDica ? <p className={s.erroDica}>{te(`${chaveDica}.dica`)}</p> : null}
            {erro.codigo === "LIMITE_EXCEDIDO" ? (
              <p className={s.erroDica}>
                {t("conviteLimite")}{" "}
                <Link href="/cadastro">{t("conviteAcao")}</Link>
              </p>
            ) : null}
          </div>
        ) : null}

        <div className={s.rodape}>
          <span className={s.contador}>{contador}</span>
          <Button type="submit" disabled={!nota || enviando}>
            {enviando ? t("gerando") : t("gerar")}
          </Button>
        </div>
        {siteKey ? <Turnstile ref={turnstile} siteKey={siteKey} /> : null}
      </form>
    </Card>
  );
}

function Arquivo({
  rotulo,
  arquivo,
  remover,
  onRemover,
}: {
  rotulo: string;
  arquivo: File;
  remover: string;
  onRemover: () => void;
}) {
  return (
    <p className={s.arquivo}>
      <span>
        {rotulo}: <strong>{arquivo.name}</strong>
      </span>
      <button type="button" className={s.remover} onClick={onRemover}>
        {remover}
      </button>
    </p>
  );
}
