"use client";

import "../../../../../ui/app/ui5-init";
import { Button } from "@ui5/webcomponents-react/Button";
import { CheckBox } from "@ui5/webcomponents-react/CheckBox";
import { Input } from "@ui5/webcomponents-react/Input";
import { Option } from "@ui5/webcomponents-react/Option";
import { Select } from "@ui5/webcomponents-react/Select";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Card } from "../../../../../ui/public/Card";
import s from "../_conta/conta.module.css";
import type { ResultadoConfig } from "./acoes";

type Idioma = "pt" | "en";
const valorDe = (e: unknown) => (e as { target: { value: string } }).target.value;

export function Configuracoes({
  inicial,
  salvar,
}: {
  inicial: { nome: string; canhotoPadrao: boolean; idiomaPadrao: Idioma };
  salvar: (e: { nome: string; canhotoPadrao: boolean; idiomaPadrao: string }) => Promise<ResultadoConfig>;
}) {
  const t = useTranslations("Configuracoes");
  const tErro = useTranslations("errosApp");
  const [nome, setNome] = useState(inicial.nome);
  const [canhoto, setCanhoto] = useState(inicial.canhotoPadrao);
  const [idioma, setIdioma] = useState<Idioma>(inicial.idiomaPadrao);
  const [msg, setMsg] = useState<"ok" | "nome" | "proibido" | "falha" | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function submeter() {
    const limpo = nome.trim();
    if (limpo.length < 1 || limpo.length > 80) return setMsg("nome");
    setSalvando(true);
    setMsg(null);
    try {
      const r = await salvar({ nome: limpo, canhotoPadrao: canhoto, idiomaPadrao: idioma });
      if (r.ok) setMsg("ok");
      else if (r.codigo === "VALIDACAO") setMsg("nome");
      else setMsg(r.codigo === "PROIBIDO" ? "proibido" : "falha");
    } catch {
      setMsg("falha");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className={s.pagina}>
      <h1 className={s.titulo}>{t("titulo")}</h1>
      <Card>
        <form
          className={s.form}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submeter();
          }}
        >
          <label className={s.campo}>
            <span>{t("nome")}</span>
            <Input
              accessibleName={t("nome")}
              value={nome}
              maxlength={80}
              valueState={msg === "nome" ? "Negative" : "None"}
              onInput={(e) => setNome(valorDe(e))}
            />
          </label>
          <CheckBox
            text={t("canhoto")}
            checked={canhoto}
            onChange={(e) => setCanhoto((e.target as unknown as { checked: boolean }).checked)}
          />
          <label className={s.campo}>
            <span>{t("idioma")}</span>
            <Select
              accessibleName={t("idioma")}
              onChange={(e) => setIdioma((e.detail as { selectedOption: { value: string } }).selectedOption.value as Idioma)}
            >
              <Option value="pt" selected={idioma === "pt"}>
                {t("idiomaPt")}
              </Option>
              <Option value="en" selected={idioma === "en"}>
                {t("idiomaEn")}
              </Option>
            </Select>
          </label>
          <Button design="Emphasized" disabled={salvando} onClick={() => void submeter()}>
            {t("salvar")}
          </Button>
          {msg === "ok" ? (
            <p role="status" className={s.ok}>
              {t("salvo")}
            </p>
          ) : null}
          {msg === "nome" ? (
            <p role="alert" className={s.erro}>
              {t("erroNome")}
            </p>
          ) : null}
          {msg === "proibido" ? (
            <p role="alert" className={s.erro}>
              {tErro("PROIBIDO")}
            </p>
          ) : null}
          {msg === "falha" ? (
            <p role="alert" className={s.erro}>
              {t("falha")}
            </p>
          ) : null}
        </form>
      </Card>
    </div>
  );
}
