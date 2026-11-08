import type { ReactNode } from "react";
import s from "./styles.module.css";

export function Card({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return (
    <section className={s.card}>
      {titulo ? <h3 className={s.cardTitle}>{titulo}</h3> : null}
      {children}
    </section>
  );
}
