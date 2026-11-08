"use client";

import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ButtonLink } from "../../../../ui/public/Button";
import { Tag } from "../../../../ui/public/Tag";
import { Conversor } from "./Conversor";
import s from "./home.module.css";

/** Topo da home: texto de venda à esquerda, conversor (e depois o resultado) à direita. */
export function Hero({ maxBytes, siteKey }: { maxBytes: number; siteKey?: string }) {
  const t = useTranslations("Hero");
  const [gerou, setGerou] = useState(false);

  return (
    <section className={s.hero} aria-labelledby="hero-titulo">
      <div className={s.heroTexto}>
        <p className={s.selo}>
          <Lock size={14} aria-hidden="true" /> {t("selo")}
        </p>
        <h1 id="hero-titulo" className={s.h1}>
          {t("titulo")}
        </h1>
        {gerou ? (
          <div className={s.convite}>
            <strong>{t("conviteTitulo")}</strong> {t("conviteTexto")}
            <div className={s.conviteAcao}>
              <ButtonLink href="/cadastro">{t("conviteAcao")}</ButtonLink>
            </div>
          </div>
        ) : (
          <>
            <p className={s.subtitulo}>{t("subtitulo")}</p>
            <p className={s.tags}>
              <Tag tom="sucesso">✓ {t("tagAssinatura")}</Tag>
              <Tag tom="sucesso">✓ {t("tagEsquema")}</Tag>
              <Tag tom="sucesso">✓ {t("tagBrasil")}</Tag>
            </p>
          </>
        )}
      </div>
      <Conversor maxBytes={maxBytes} {...(siteKey ? { siteKey } : {})} onResultado={setGerou} />
    </section>
  );
}
