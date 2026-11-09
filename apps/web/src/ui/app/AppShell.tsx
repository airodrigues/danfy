"use client";

import "./ui5-init";
import "@ui5/webcomponents-icons/dist/menu2.js";
import { Avatar } from "@ui5/webcomponents-react/Avatar";
import { Button } from "@ui5/webcomponents-react/Button";
import { Menu } from "@ui5/webcomponents-react/Menu";
import { MenuItem } from "@ui5/webcomponents-react/MenuItem";
import { MenuSeparator } from "@ui5/webcomponents-react/MenuSeparator";
import { ShellBar } from "@ui5/webcomponents-react/ShellBar";
import { ShellBarBranding } from "@ui5/webcomponents-react/ShellBarBranding";
import { ShellBarSpacer } from "@ui5/webcomponents-react/ShellBarSpacer";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type ReactNode } from "react";
import { Link, usePathname, useRouter } from "../../i18n/navigation";
import { LocaleSwitch } from "../public/LocaleSwitch";
import { ThemeToggle } from "../public/ThemeToggle";
import type { Theme } from "../tokens";
import s from "./app.module.css";

const ITENS_BASE = [
  { chave: "historico", href: "/app" },
  { chave: "chaves", href: "/app/chaves" },
  { chave: "configuracoes", href: "/app/configuracoes" },
  // Documentação abre em outra aba: a área logada continua aberta onde estava.
  { chave: "docs", href: "/docs/api", novaAba: true },
] as const;

const ITEM_ADMIN = { chave: "admin", href: "/admin" } as const;

type Item = (typeof ITENS_BASE)[number] | typeof ITEM_ADMIN;

function ativo(pathname: string, item: Item): boolean {
  if (item.chave === "admin") return pathname === "/admin" || pathname.startsWith("/admin/");
  if (item.chave === "historico") return pathname === "/app" || pathname.startsWith("/app/geracoes");
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function iniciais(email: string): string {
  const local = email.split("@")[0] ?? "";
  return local.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2).toUpperCase() || "?";
}

export interface AppShellProps {
  email: string;
  /** Server Action: encerra a sessão e redireciona para a home. */
  sair: () => Promise<void>;
  temaInicial: Theme;
  /** Administrador da plataforma: ganha o item "Administração" na navegação. */
  isAdmin?: boolean;
  children: ReactNode;
}

export function AppShell({ email, sair, temaInicial, isAdmin = false, children }: AppShellProps) {
  const t = useTranslations("App");
  const ts = useTranslations("Shell");
  const tt = useTranslations("Theme");
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale();
  const ITENS: readonly Item[] = isAdmin ? [...ITENS_BASE, ITEM_ADMIN] : ITENS_BASE;

  const botaoMenu = useRef<HTMLElement | null>(null);
  const [menuNav, setMenuNav] = useState(false);
  const [perfilAlvo, setPerfilAlvo] = useState<HTMLElement | null>(null);

  return (
    <>
      <a className={s.pular} href="#conteudo">
        {t("ir")}
      </a>
      <ShellBar
        branding={
          <ShellBarBranding>
            <span className={s.marca}>Danfy</span>
          </ShellBarBranding>
        }
        startButton={
          <Button
            ref={botaoMenu as never}
            className={s.menuMovel}
            icon="menu2"
            design="Transparent"
            tooltip={t("menuNavegacao")}
            accessibleName={t("menuNavegacao")}
            onClick={() => setMenuNav((v) => !v)}
          />
        }
        content={[
          <nav key="nav" className={s.navDesktop} aria-label={ts("navegacao")}>
            {ITENS.map((item) => (
              <Link
                key={item.chave}
                href={item.href}
                className={s.item}
                aria-current={ativo(pathname, item) ? "page" : undefined}
                {...("novaAba" in item && item.novaAba ? { target: "_blank", rel: "noopener" } : {})}
              >
                {t(`nav.${item.chave}`)}
              </Link>
            ))}
          </nav>,
          <ShellBarSpacer key="espaco" />,
          <span key="idioma" className={s.acoes}>
            <LocaleSwitch />
          </span>,
          <span key="tema" className={s.acoes}>
            <ThemeToggle
              initial={temaInicial}
              label={tt("label")}
              names={{ light: tt("light"), dark: tt("dark"), system: tt("system") }}
            />
          </span>,
        ]}
        profile={<Avatar initials={iniciais(email)} accessibleName={t("contaMenu")} />}
        accessibilityAttributes={{ profile: { hasPopup: "menu", name: t("contaMenu") } }}
        onProfileClick={(e) => setPerfilAlvo(e.detail.targetRef)}
      />

      <Menu
        open={menuNav}
        opener={botaoMenu.current ?? undefined}
        onClose={() => setMenuNav(false)}
        onItemClick={(e) => {
          const href = e.detail.item.dataset.href;
          if (!href) return;
          if (e.detail.item.dataset.novaAba === "true") window.open(`/${locale}${href}`, "_blank", "noopener");
          else router.push(href as never);
        }}
      >
        {ITENS.map((item) => (
          <MenuItem
            key={item.chave}
            text={t(`nav.${item.chave}`)}
            data-href={item.href}
            data-nova-aba={"novaAba" in item && item.novaAba ? "true" : undefined}
          />
        ))}
      </Menu>

      <Menu
        open={perfilAlvo !== null}
        opener={perfilAlvo ?? undefined}
        onClose={() => setPerfilAlvo(null)}
        onItemClick={(e) => {
          const acao = e.detail.item.dataset.acao;
          if (acao === "perfil") router.push("/app/perfil");
          if (acao === "sair") void sair();
        }}
      >
        <MenuItem text={email} disabled />
        <MenuSeparator />
        <MenuItem text={t("perfil")} data-acao="perfil" />
        <MenuItem text={t("sair")} data-acao="sair" />
      </Menu>

      <main id="conteudo" className={s.conteudo}>
        {children}
      </main>
    </>
  );
}
