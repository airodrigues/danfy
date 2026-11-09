"use client";

import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link } from "../../i18n/navigation";
import type { Theme } from "../tokens";
import { ButtonLink } from "./Button";
import { LocaleSwitch } from "./LocaleSwitch";
import s from "./styles.module.css";
import { ThemeToggle } from "./ThemeToggle";

const ANCORAS = [
  ["como-funciona", "comoFunciona"],
  ["privacidade", "privacidade"],
  ["api", "api"],
  ["faq", "faq"],
] as const;

/** `logado`: indício de sessão (cookie do Supabase), só para a interface — nenhuma decisão de acesso usa isso. */
export function ShellBar({ temaInicial = "system", logado = false }: { temaInicial?: Theme; logado?: boolean }) {
  const t = useTranslations("Shell");
  const tt = useTranslations("Theme");
  const [aberto, setAberto] = useState(false);
  const fechar = () => setAberto(false);

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto]);

  return (
    <header className={s.shell}>
      <div className={s.shellInner}>
        <Link href="/" className={s.logo} onClick={fechar}>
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
            {ANCORAS.map(([hash, chave]) => (
              <Link
                key={hash}
                className={s.navLink}
                href={{ pathname: "/", hash }}
                onClick={fechar}
              >
                {t(chave)}
              </Link>
            ))}
          </div>
          <div className={s.navActions}>
            <LocaleSwitch />
            <ThemeToggle
              initial={temaInicial}
              label={tt("label")}
              names={{ light: tt("light"), dark: tt("dark"), system: tt("system") }}
            />
            {logado ? (
              <ButtonLink href="/app">{t("minhaConta")}</ButtonLink>
            ) : (
              <>
                <ButtonLink href="/entrar" variante="secundario">
                  {t("entrar")}
                </ButtonLink>
                <ButtonLink href="/cadastro">{t("criarConta")}</ButtonLink>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
