"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState, type FormEvent } from "react";
import { Link } from "../../../../i18n/navigation";
import { rastrear } from "../../../../ui/analytics";
import { Button } from "../../../../ui/public/Button";
import { Card } from "../../../../ui/public/Card";
import { Dropzone } from "../../../../ui/public/Dropzone";
import { Tag } from "../../../../ui/public/Tag";
import { Turnstile, type TurnstileHandle } from "../../../../ui/public/Turnstile";
import s from "./home.module.css";
import { Resultado, type MetaResultado } from "./Resultado";

interface ErroUi {
  codigo: string;
  mensagem: string;
  motivo?: string;
}

type Estado =
  | { tipo: "inicial" }
  | { tipo: "enviando" }
  | { tipo: "resultado"; pdf: Uint8Array; meta: MetaResultado }
  | { tipo: "erro"; erro: ErroUi };

interface Cota {
  limite: number;
  restante: number;
}

function lerCota(h: Headers): Cota | null {
  const limite = Number(h.get("X-Danfy-Quota-Limit"));
  const restante = Number(h.get("X-Danfy-Quota-Remaining"));
  return h.get("X-Danfy-Quota-Limit") && Number.isFinite(limite) && Number.isFinite(restante)
    ? { limite, restante }
    : null;
}

function decodificar(v: string | null): string {
  if (!v) return "";
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

async function lerErro(res: Response): Promise<ErroUi> {
  try {
    const corpo = (await res.json()) as { codigo?: unknown; mensagem?: unknown; detalhes?: unknown };
    const detalhes = (corpo.detalhes ?? {}) as Record<string, unknown>;
    return {
      codigo: typeof corpo.codigo === "string" ? corpo.codigo : "ERRO_INTERNO",
      mensagem: typeof corpo.mensagem === "string" ? corpo.mensagem : "",
      ...(typeof detalhes["motivo"] === "string" ? { motivo: detalhes["motivo"] } : {}),
    };
  } catch {
    // Rejeição de corpo grande pela plataforma vem sem JSON.
    return { codigo: res.status === 413 ? "ARQUIVO_GRANDE" : "ERRO_INTERNO", mensagem: "" };
  }
}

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
    try {
      const fd = new FormData();
      fd.set("xml", nota);
      if (evento) fd.set("evento", evento);
      else fd.set("situacao", situacao);
      if (canhoto) fd.set("canhoto", "true");
      if (turnstile.current) {
        // Sem token o servidor responde 401 TURNSTILE, que a tela mostra normalmente.
        const token = await turnstile.current.obterToken().catch(() => undefined);
        if (token) fd.set("cf-turnstile-response", token);
      }
      const res = await fetch("/api/web/danfse", {
        method: "POST",
        body: fd,
        headers: { "x-danfy-locale": locale },
      });
      const novaCota = lerCota(res.headers);
      if (novaCota) setCota(novaCota);
      if (!res.ok) {
        setEstado({ tipo: "erro", erro: await lerErro(res) });
        return;
      }
      const pdf = new Uint8Array(await res.arrayBuffer());
      const centavos = res.headers.get("X-Danfy-Valor-Centavos");
      const meta: MetaResultado = {
        numero: res.headers.get("X-Danfy-Numero") ?? "",
        prestador: decodificar(res.headers.get("X-Danfy-Prestador")),
        valorCentavos: centavos ? Number(centavos) : undefined,
        situacao: res.headers.get("X-Danfy-Situacao") ?? "normal",
        tpAmb: res.headers.get("X-Danfy-Tp-Amb") ?? "1",
      };
      setNota(null);
      setEvento(null);
      setEstado({ tipo: "resultado", pdf, meta });
      onResultado?.(true);
      rastrear("pdf_gerado", { canal: "anonimo" });
    } catch {
      setEstado({ tipo: "erro", erro: { codigo: "REDE", mensagem: "" } });
    }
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
  const chaveDica = erro
    ? [`${erro.codigo}_${erro.motivo ?? ""}`, erro.codigo, "ERRO_INTERNO"].find((k) => te.has(`${k}.dica`))
    : undefined;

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
