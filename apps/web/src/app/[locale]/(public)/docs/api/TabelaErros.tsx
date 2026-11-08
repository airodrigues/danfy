import type { LinhaErro } from "./dados";
import s from "./docs.module.css";

export function TabelaErros({
  linhas,
  colunas,
}: {
  linhas: LinhaErro[];
  colunas: { codigo: string; http: string; quando: string; fazer: string };
}) {
  return (
    <div className={s.tabelaWrap}>
      <table className={s.tabela}>
        <thead>
          <tr>
            <th scope="col">{colunas.codigo}</th>
            <th scope="col">{colunas.http}</th>
            <th scope="col">{colunas.quando}</th>
            <th scope="col">{colunas.fazer}</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.codigo}>
              <td>
                <code>{l.codigo}</code>
              </td>
              <td>{l.status}</td>
              <td>{l.quando}</td>
              <td>{l.fazer}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
