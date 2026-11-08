import { Fragment, type ReactNode } from "react";
import type { Bloco } from "../../content/markdown";
import s from "./legal.module.css";

/** **negrito**, [texto](url) e mailto automático para e-mails. */
function inline(texto: string): ReactNode[] {
  const partes = texto.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g);
  return partes.map((p, i) => {
    if (p.startsWith("**")) return <strong key={i}>{p.slice(2, -2)}</strong>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(p);
    if (link) return <a key={i} href={link[2]}>{link[1]}</a>;
    if (/^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(p)) return <a key={i} href={`mailto:${p}`}>{p}</a>;
    return <Fragment key={i}>{p}</Fragment>;
  });
}

export function PaginaLegal({
  titulo,
  blocos,
  faixa,
}: {
  titulo: string;
  blocos: Bloco[];
  /** Texto da faixa de rascunho; `null` quando a revisão jurídica já foi concluída. */
  faixa: string | null;
}) {
  return (
    <article className={s.legal}>
      {faixa ? (
        <p role="note" className={s.faixa}>
          {faixa}
        </p>
      ) : null}
      <h1 className={s.h1}>{titulo}</h1>
      {blocos.map((b, i) => {
        if (b.tipo === "h2") return <h2 key={i} className={s.h2}>{b.texto}</h2>;
        if (b.tipo === "h3") return <h3 key={i} className={s.h3}>{b.texto}</h3>;
        if (b.tipo === "ul")
          return (
            <ul key={i} className={s.lista}>
              {b.itens.map((it, j) => <li key={j}>{inline(it)}</li>)}
            </ul>
          );
        return <p key={i} className={s.p}>{inline(b.texto)}</p>;
      })}
    </article>
  );
}
