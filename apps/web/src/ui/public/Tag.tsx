import type { ReactNode } from "react";
import s from "./styles.module.css";

const CLASSE = {
  sucesso: s.tagSuccess!,
  erro: s.tagError!,
  info: s.tagInfo!,
  neutro: s.tagNeutral!,
};

export function Tag({
  tom = "neutro",
  children,
}: {
  tom?: keyof typeof CLASSE;
  children: ReactNode;
}) {
  return <span className={`${s.tag} ${CLASSE[tom]}`}>{children}</span>;
}
