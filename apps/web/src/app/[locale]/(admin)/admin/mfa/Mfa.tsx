"use client";

import "../../../../../ui/app/ui5-init";
import { Button } from "@ui5/webcomponents-react/Button";
import { Input } from "@ui5/webcomponents-react/Input";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Card } from "../../../../../ui/public/Card";
import type { EstadoMfa } from "../../../../../server/identity/mfa";
import s from "../admin.module.css";
import type { ResultadoCadastro } from "./acoes";

export interface MfaProps {
  locale: string;
  estado: EstadoMfa;
  iniciar: () => Promise<ResultadoCadastro>;
  verificar: (fatorId: string, codigo: string) => Promise<{ ok: boolean }>;
  /** Navegação completa após verificar (cookies novos; o layout reavalia a sessão). Injetável para teste. */
  concluir?: (destino: string) => void;
}

const valorDe = (e: unknown) => (e as { target: { value: string } }).target.value;

export function Mfa({ locale, estado, iniciar, verificar, concluir }: MfaProps) {
  const t = useTranslations("Admin.mfa");
  const [fatorId, setFatorId] = useState(estado.modo === "desafio" ? estado.fatorId : null);
  const [qr, setQr] = useState<{ img: string; segredo: string } | null>(null);
  const [codigo, setCodigo] = useState("");
  const [msg, setMsg] = useState<"codigo" | "falha" | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function configurar() {
    setOcupado(true);
    setMsg(null);
    try {
      const r = await iniciar();
      if (r.ok) {
        setFatorId(r.fatorId);
        setQr({ img: r.qr, segredo: r.segredo });
      } else setMsg("falha");
    } catch {
      setMsg("falha");
    } finally {
      setOcupado(false);
    }
  }

  async function enviar() {
    if (!fatorId) return;
    setOcupado(true);
    setMsg(null);
    try {
      const r = await verificar(fatorId, codigo.trim());
      if (r.ok) {
        const destino = `/${locale}/admin`;
        // Navegação completa: o servidor relê os cookies já com aal2.
        (concluir ?? ((d) => window.location.assign(d)))(destino);
        return;
      }
      setMsg("codigo");
    } catch {
      setMsg("falha");
    } finally {
      setOcupado(false);
    }
  }

  const pedeCodigo = fatorId !== null;
  return (
    <>
      <h1 className={s.titulo}>{t("titulo")}</h1>
      <Card>
        <form
          className={s.form}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (pedeCodigo) void enviar();
          }}
        >
          <p className={s.intro}>{estado.modo === "cadastro" ? t("cadastroIntro") : t("desafioIntro")}</p>
          {!pedeCodigo ? (
            <Button design="Emphasized" disabled={ocupado} onClick={() => void configurar()}>
              {t("configurar")}
            </Button>
          ) : null}
          {qr ? (
            <>
              {/* O Supabase devolve o QR como data URI SVG: vai direto no <img>. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={s.qr} src={qr.img} alt={t("qrAlt")} />
              <p className={s.mudo}>
                {t("segredo")}{" "}
                <code className={s.mono}>{qr.segredo}</code>
              </p>
            </>
          ) : null}
          {pedeCodigo ? (
            <>
              <label className={s.campo}>
                <span>{t("codigo")}</span>
                <Input
                  accessibleName={t("codigo")}
                  value={codigo}
                  maxlength={6}
                  valueState={msg === "codigo" ? "Negative" : "None"}
                  onInput={(e) => setCodigo(valorDe(e).replace(/\D/g, ""))}
                />
              </label>
              <Button design="Emphasized" disabled={ocupado || codigo.length !== 6} onClick={() => void enviar()}>
                {t("verificar")}
              </Button>
            </>
          ) : null}
          {msg === "codigo" ? (
            <p role="alert" className={s.erro}>
              {t("erroCodigo")}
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
