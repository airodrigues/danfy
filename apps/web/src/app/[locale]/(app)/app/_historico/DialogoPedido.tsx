"use client";

import "../../../../../ui/app/ui5-init";
import { Button } from "@ui5/webcomponents-react/Button";
import { Dialog } from "@ui5/webcomponents-react/Dialog";
import { Input } from "@ui5/webcomponents-react/Input";
import { Option } from "@ui5/webcomponents-react/Option";
import { Select } from "@ui5/webcomponents-react/Select";
import { TextArea } from "@ui5/webcomponents-react/TextArea";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { rastrear } from "../../../../../ui/analytics";
import type { ResultadoPedido } from "../acoes";
import s from "./historico.module.css";
import { validarPedido, type CampoPedido } from "./pedido-validacao";

type Uso = "web" | "api" | "ambos";
const valorDe = (e: unknown) => (e as { target: { value: string } }).target.value;

export function DialogoPedido({
  aberto,
  onFechar,
  onEnviado,
  enviar,
}: {
  aberto: boolean;
  onFechar: () => void;
  onEnviado: () => void;
  enviar: (e: { volume: number; uso: Uso; telefone?: string; mensagem?: string }) => Promise<ResultadoPedido>;
}) {
  const t = useTranslations("Historico.pedido");
  const [volume, setVolume] = useState("");
  const [uso, setUso] = useState<Uso>("api");
  const [telefone, setTelefone] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [erros, setErros] = useState<CampoPedido[]>([]);
  const [falha, setFalha] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState(false);

  async function submeter() {
    const invalidos = validarPedido({ volume, telefone, mensagem });
    setErros(invalidos);
    setFalha(false);
    if (invalidos.length > 0) return;
    setEnviando(true);
    try {
      const r = await enviar({
        volume: Number(volume.trim()),
        uso,
        ...(telefone.trim() ? { telefone: telefone.trim() } : {}),
        ...(mensagem.trim() ? { mensagem: mensagem.trim() } : {}),
      });
      if (r.ok || r.codigo === "PEDIDO_JA_ABERTO") {
        if (r.ok) rastrear("pedido_limite");
        setFeito(true);
        onEnviado();
      } else if (r.codigo === "VALIDACAO" && (r.campo === "volume" || r.campo === "telefone" || r.campo === "mensagem")) {
        setErros([r.campo]);
      } else {
        setFalha(true);
      }
    } catch {
      setFalha(true);
    } finally {
      setEnviando(false);
    }
  }

  const estado = (c: CampoPedido) => (erros.includes(c) ? "Negative" : "None");
  return (
    <Dialog
      open={aberto}
      headerText={t("titulo")}
      onClose={onFechar}
      footer={
        feito ? (
          <Button design="Emphasized" onClick={onFechar}>
            {t("fechar")}
          </Button>
        ) : (
          <>
            <Button design="Emphasized" disabled={enviando} onClick={() => void submeter()}>
              {t("enviar")}
            </Button>
            <Button design="Transparent" onClick={onFechar}>
              {t("cancelar")}
            </Button>
          </>
        )
      }
    >
      {feito ? (
        <p role="status">{t("enviado")}</p>
      ) : (
        <form
          className={s.formPedido}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submeter();
          }}
        >
          <p>{t("intro")}</p>
          <label className={s.campoPedido}>
            <span>{t("volume")}</span>
            <Input
              type="Number"
              accessibleName={t("volume")}
              value={volume}
              valueState={estado("volume")}
              onInput={(e) => setVolume(valorDe(e))}
            />
            {erros.includes("volume") ? <span role="alert">{t("erroVolume")}</span> : null}
          </label>
          <label className={s.campoPedido}>
            <span>{t("uso")}</span>
            <Select accessibleName={t("uso")} onChange={(e) => setUso(((e.detail as { selectedOption: { value: string } }).selectedOption.value) as Uso)}>
              <Option value="api" selected={uso === "api"}>{t("usoApi")}</Option>
              <Option value="web" selected={uso === "web"}>{t("usoWeb")}</Option>
              <Option value="ambos" selected={uso === "ambos"}>{t("usoAmbos")}</Option>
            </Select>
          </label>
          <label className={s.campoPedido}>
            <span>{t("telefone")}</span>
            <Input
              type="Tel"
              accessibleName={t("telefone")}
              value={telefone}
              maxlength={30}
              valueState={estado("telefone")}
              onInput={(e) => setTelefone(valorDe(e))}
            />
            {erros.includes("telefone") ? <span role="alert">{t("erroTelefone")}</span> : null}
          </label>
          <label className={s.campoPedido}>
            <span>{t("mensagem")}</span>
            <TextArea
              accessibleName={t("mensagem")}
              rows={4}
              value={mensagem}
              valueState={estado("mensagem")}
              onInput={(e) => setMensagem(valorDe(e))}
            />
            {erros.includes("mensagem") ? <span role="alert">{t("erroMensagem")}</span> : null}
          </label>
          {falha ? <p role="alert">{t("falha")}</p> : null}
        </form>
      )}
    </Dialog>
  );
}
