"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { rethrowRedirect } from "../../../../ui/app/redirect";
import s from "../../../../ui/public/auth.module.css";
import { Button } from "../../../../ui/public/Button";

type Codigo = "CONFIRMACAO_INVALIDA" | "PROIBIDO" | "ERRO";

export function ConcluirExclusao({
  email,
  excluir,
}: {
  email: string;
  /** Server Action: em sucesso encerra a sessão e redireciona; só falhas voltam. */
  excluir: (confirmacaoEmail: string) => Promise<{ ok: false; codigo: Codigo }>;
}) {
  const t = useTranslations("Concluir");
  const tErro = useTranslations("errosApp");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState<Codigo | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setEnviando(true);
    setErro(null);
    try {
      const r = await excluir(confirmacao);
      setErro(r.codigo);
    } catch (e) {
      rethrowRedirect(e);
      setErro("ERRO");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className={s.caixa}>
      <h1 className={s.h1}>{t("titulo")}</h1>
      <p className={s.sub}>{t("texto", { email })}</p>
      <form
        className={s.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void enviar();
        }}
      >
        <label className={s.campo}>
          <span className={s.rotulo}>{t("campo")}</span>
          <input
            className={s.entrada}
            type="email"
            autoComplete="off"
            value={confirmacao}
            onChange={(e) => setConfirmacao(e.target.value)}
          />
        </label>
        {erro ? (
          <p role="alert" className={s.erro}>
            {erro === "ERRO" ? t("falha") : tErro(erro)}
          </p>
        ) : null}
        <Button type="submit" disabled={enviando}>
          {t("concluir")}
        </Button>
      </form>
    </div>
  );
}
