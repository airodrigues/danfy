"use client";

import "../../../../../ui/app/ui5-init";
import { Button } from "@ui5/webcomponents-react/Button";
import { Input } from "@ui5/webcomponents-react/Input";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Card } from "../../../../../ui/public/Card";
import type { Settings, SettingsNumericas } from "../../../../../server/settings";
import s from "../admin.module.css";
import type { ResultadoLimites } from "./acoes";

export type Faixas = Record<keyof SettingsNumericas, readonly [number, number]>;

const CHAVES: (keyof SettingsNumericas)[] = [
  "anon_limite_diario",
  "gratis_limite_mensal",
  "retencao_dias",
  "xml_tamanho_max",
  "api_rajada_por_minuto",
];
const CHAVES_EMAIL = ["contato_email", "aviso_email"] as const;
type ChaveEmail = (typeof CHAVES_EMAIL)[number];
type Valor = number | string;
// Mesma regra do servidor (a validação definitiva é lá); aqui só dá retorno imediato.
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const valorDe = (e: unknown) => (e as { target: { value: string } }).target.value;

export interface LimitesProps {
  atuais: Settings;
  faixas: Faixas;
  salvar: (valores: Partial<Record<string, Valor>>) => Promise<ResultadoLimites>;
}

export function Limites({ atuais, faixas, salvar }: LimitesProps) {
  const t = useTranslations("Admin.limites");
  const [campos, setCampos] = useState<Record<string, string>>(() =>
    Object.fromEntries([...CHAVES, ...CHAVES_EMAIL].map((k) => [k, String(atuais[k])])),
  );
  const [vigentes, setVigentes] = useState<Settings>(atuais);
  const [erros, setErros] = useState<Record<string, true>>({});
  const [revisando, setRevisando] = useState<Partial<Record<string, Valor>> | null>(null);
  const [msg, setMsg] = useState<"ok" | "nada" | "falha" | null>(null);
  const [salvando, setSalvando] = useState(false);

  function revisar() {
    setMsg(null);
    const novos: Partial<Record<string, Valor>> = {};
    const e: Record<string, true> = {};
    for (const k of CHAVES) {
      const texto = campos[k]!.trim();
      const n = Number(texto);
      const [min, max] = faixas[k];
      if (texto === "" || !Number.isInteger(n) || n < min || n > max) e[k] = true;
      else if (n !== vigentes[k]) novos[k] = n;
    }
    for (const k of CHAVES_EMAIL) {
      const texto = campos[k]!.trim();
      const invalido =
        (texto === "" && k === "contato_email") || (texto !== "" && (texto.length > 254 || !EMAIL_RE.test(texto)));
      if (invalido) e[k] = true;
      else if (texto !== vigentes[k]) novos[k] = texto;
    }
    setErros(e);
    if (Object.keys(e).length > 0) return;
    if (Object.keys(novos).length === 0) return setMsg("nada");
    setRevisando(novos);
  }

  async function confirmar() {
    if (!revisando) return;
    setSalvando(true);
    try {
      const r = await salvar(revisando);
      if (r.ok) {
        setVigentes((v) => ({ ...v, ...revisando }) as Settings);
        setCampos((c) => ({ ...c, ...Object.fromEntries(Object.entries(revisando).map(([k, v]) => [k, String(v)])) }));
        setMsg("ok");
      } else if (r.codigo === "VALIDACAO" && r.campo) {
        setErros({ [r.campo]: true });
      } else setMsg("falha");
    } catch {
      setMsg("falha");
    } finally {
      setRevisando(null);
      setSalvando(false);
    }
  }

  const mostrar = (v: Valor | undefined) => (v === "" ? t("vazioAmbiente") : String(v));

  return (
    <>
      <h1 className={s.titulo}>{t("titulo")}</h1>
      <p className={s.intro}>{t("intro")}</p>
      <Card>
        <form
          className={s.form}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            revisar();
          }}
        >
          <h2 className={s.subtitulo}>{t("grupoLimites")}</h2>
          {CHAVES.map((k) => (
            <label key={k} className={s.campo}>
              <span>{t(`campos.${k}`)}</span>
              <Input
                accessibleName={t(`campos.${k}`)}
                type="Number"
                value={campos[k]!}
                disabled={revisando !== null}
                valueState={erros[k] ? "Negative" : "None"}
                onInput={(e) => setCampos((c) => ({ ...c, [k]: valorDe(e) }))}
              />
              {erros[k] ? (
                <span role="alert" className={s.erro}>
                  {t("erroFaixa", { min: faixas[k][0], max: faixas[k][1] })}
                </span>
              ) : null}
            </label>
          ))}
          <h2 className={s.subtitulo}>{t("grupoEmails")}</h2>
          {CHAVES_EMAIL.map((k: ChaveEmail) => (
            <label key={k} className={s.campo}>
              <span>{t(`campos.${k}`)}</span>
              <Input
                accessibleName={t(`campos.${k}`)}
                type="Email"
                value={campos[k]!}
                maxlength={254}
                disabled={revisando !== null}
                valueState={erros[k] ? "Negative" : "None"}
                onInput={(e) => setCampos((c) => ({ ...c, [k]: valorDe(e) }))}
              />
              <span className={s.mudo}>{t(`ajuda.${k}`)}</span>
              {erros[k] ? (
                <span role="alert" className={s.erro}>
                  {t("erroEmail")}
                </span>
              ) : null}
            </label>
          ))}
          {revisando ? (
            <section className={s.form} aria-label={t("confirmarTitulo")}>
              <h2 className={s.subtitulo}>{t("confirmarTitulo")}</h2>
              <p className={s.mudo}>{t("confirmarTexto")}</p>
              <ul>
                {Object.entries(revisando).map(([k, v]) => (
                  <li key={k}>
                    {t(`campos.${k as keyof Settings}`)}: {t("de", { de: mostrar(vigentes[k as keyof Settings]), para: mostrar(v) })}
                  </li>
                ))}
              </ul>
              <div className={s.linhaBotoes}>
                <Button design="Emphasized" disabled={salvando} onClick={() => void confirmar()}>
                  {t("confirmar")}
                </Button>
                <Button design="Transparent" disabled={salvando} onClick={() => setRevisando(null)}>
                  {t("cancelar")}
                </Button>
              </div>
            </section>
          ) : (
            <Button design="Emphasized" onClick={revisar}>
              {t("revisar")}
            </Button>
          )}
          {msg === "ok" ? (
            <p role="status" className={s.ok}>
              {t("salvo")}
            </p>
          ) : null}
          {msg === "nada" ? (
            <p role="status" className={s.mudo}>
              {t("semMudanca")}
            </p>
          ) : null}
          {msg === "falha" ? (
            <p role="alert" className={s.erro}>
              {t("falha")}
            </p>
          ) : null}
        </form>
      </Card>
    </>
  );
}
