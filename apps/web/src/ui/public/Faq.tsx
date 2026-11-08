import type { ReactNode } from "react";
import s from "./styles.module.css";

export function Faq({ itens }: { itens: { pergunta: string; resposta: ReactNode }[] }) {
  return (
    <div className={s.faq}>
      {itens.map((i) => (
        <details key={i.pergunta} className={s.faqItem}>
          <summary>{i.pergunta}</summary>
          <p>{i.resposta}</p>
        </details>
      ))}
    </div>
  );
}
