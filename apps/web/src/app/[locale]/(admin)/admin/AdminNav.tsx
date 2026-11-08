"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "../../../../i18n/navigation";
import s from "./admin.module.css";

const ITENS = [
  { chave: "visao", href: "/admin" },
  { chave: "organizacoes", href: "/admin/organizacoes" },
  { chave: "pedidos", href: "/admin/pedidos" },
  { chave: "limites", href: "/admin/limites" },
  { chave: "auditoria", href: "/admin/auditoria" },
] as const;

export function AdminNav() {
  const t = useTranslations("Admin");
  const pathname = usePathname();
  return (
    <nav className={s.nav} aria-label={t("navegacao")}>
      {ITENS.map((i) => (
        <Link key={i.chave} href={i.href} className={s.navItem} aria-current={pathname === i.href ? "page" : undefined}>
          {t(`nav.${i.chave}`)}
        </Link>
      ))}
    </nav>
  );
}
