"use client";

import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "../../i18n/navigation";
import type { Theme } from "../tokens";
import { ButtonLink } from "./Button";
import { LocaleSwitch } from "./LocaleSwitch";
import s from "./styles.module.css";
import { ThemeToggle } from "./ThemeToggle";

export function ShellBar({
  temaInicial = "system",
}: {
  variante: "publica";
  temaInicial?: Theme;
}) {
  const t = useTranslations("Shell");
  const tt = useTranslations("Theme");
  const [aberto, setAberto] = useState(false);
  return (
    <header className={s.shell}>
      <div className={s.shellInner}>
        <Link href="/" className={s.logo}>
          Danfy
        </Link>
        <button
          type="button"
          className={s.menuBtn}
          aria-expanded={aberto}
          aria-controls="dfy-menu"
          aria-label={aberto ? t("fecharMenu") : t("abrirMenu")}
          onClick={() => setAberto((v) => !v)}
        >
          {aberto ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <nav id="dfy-menu" className={s.nav} data-aberto={aberto} aria-label={t("navegacao")}>
          <div className={s.navLinks}>
            <a className={s.navLink} href="#como-funciona">{t("comoFunciona")}</a>
            <a className={s.navLink} href="#privacidade">{t("privacidade")}</a>
            <a className={s.navLink} href="#api">{t("api")}</a>
            <a className={s.navLink} href="#faq">{t("faq")}</a>
          </div>
          <div className={s.navActions}>
            <LocaleSwitch />
            <ThemeToggle
              initial={temaInicial}
              label={tt("label")}
              names={{ light: tt("light"), dark: tt("dark"), system: tt("system") }}
            />
            <ButtonLink href="/entrar" variante="secundario">{t("entrar")}</ButtonLink>
            <ButtonLink href="/cadastro">{t("criarConta")}</ButtonLink>
          </div>
        </nav>
      </div>
    </header>
  );
}
