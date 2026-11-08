import s from "./app.module.css";
import { CLASSE_APP } from "./tema";

/** Esqueleto do layout da área logada (barra + conteúdo), sem UI5: aparece enquanto o UI5 carrega. */
export function Esqueleto({ rotulo }: { rotulo: string }) {
  return (
    <div className={`${CLASSE_APP} ${s.raiz}`} role="status" aria-busy="true" aria-label={rotulo}>
      <div className={s.esqBarra}>
        <span className={s.marca}>Danfy</span>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`${s.esqBloco} ${s.esqLinha}`} />
        ))}
      </div>
      <div className={s.conteudo}>
        <div className={`${s.esqBloco} ${s.esqLinha}`} style={{ width: "10rem", height: "1.5rem" }} />
        <div className={s.esqCard} />
      </div>
    </div>
  );
}
