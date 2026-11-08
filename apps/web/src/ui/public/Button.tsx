import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import { Link } from "../../i18n/navigation";
import s from "./styles.module.css";

type Variante = "primario" | "secundario" | "fantasma";
const CLASSE: Record<Variante, string> = {
  primario: s.btnPrimary!,
  secundario: s.btnSecondary!,
  fantasma: s.btnGhost!,
};

export function Button({
  variante = "primario",
  children,
  ...resto
}: { variante?: Variante; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...resto} className={`${s.btn} ${CLASSE[variante]}`}>
      {children}
    </button>
  );
}

/** Link com aparencia de botao (ancora interna, com pathname traduzido). */
export function ButtonLink({
  variante = "primario",
  href,
  children,
}: {
  variante?: Variante;
  href: ComponentProps<typeof Link>["href"];
  children: ReactNode;
}) {
  return (
    <Link href={href} className={`${s.btn} ${CLASSE[variante]}`}>
      {children}
    </Link>
  );
}

/** Âncora comum (download, link externo) com aparência de botão. */
export function ButtonAnchor({
  variante = "primario",
  children,
  ...resto
}: { variante?: Variante; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a {...resto} className={`${s.btn} ${CLASSE[variante]}`}>
      {children}
    </a>
  );
}
