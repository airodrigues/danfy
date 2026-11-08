import { useTranslations } from "next-intl";
import { Card } from "../../../../ui/public/Card";
import type { Estatisticas } from "../../../../server/admin/stats";
import s from "./admin.module.css";

const LARG = 600;
const ALT = 160;

function Grafico({ porDia }: { porDia: Estatisticas["porDia"] }) {
  const t = useTranslations("Admin.visao");
  const maximo = Math.max(1, ...porDia.map((d) => d.sucesso + d.erro));
  const passo = LARG / porDia.length;
  const largura = passo * 0.7;
  const y = (n: number) => (n / maximo) * (ALT - 4);
  return (
    <svg className={s.grafico} viewBox={`0 0 ${LARG} ${ALT}`} role="img" aria-label={t("graficoDescricao")}>
      <line className={s.eixo} x1="0" x2={LARG} y1={ALT - 0.5} y2={ALT - 0.5} />
      {porDia.map((d, i) => {
        const x = i * passo + (passo - largura) / 2;
        const hs = y(d.sucesso);
        const he = y(d.erro);
        return (
          <g key={d.dia}>
            <title>{`${d.dia}: ${t("sucesso")} ${d.sucesso}, ${t("erro")} ${d.erro}`}</title>
            <rect className={s.barraSucesso} x={x} y={ALT - hs} width={largura} height={hs} />
            <rect className={s.barraErro} x={x} y={ALT - hs - he} width={largura} height={he} />
          </g>
        );
      })}
    </svg>
  );
}

export function VisaoGeral({ dados }: { dados: Estatisticas }) {
  const t = useTranslations("Admin.visao");
  const nf = new Intl.NumberFormat();
  return (
    <>
      <h1 className={s.titulo}>{t("titulo")}</h1>
      <Card titulo={t("pedidosAbertos")}>
        <p className={s.numeroGrande}>{nf.format(dados.pedidosAbertos)}</p>
      </Card>
      <Card titulo={t("porDia")}>
        <Grafico porDia={dados.porDia} />
        <ul className={s.legenda}>
          <li>
            <span className={s.amostra} style={{ background: "var(--dfy-success)" }} />
            {t("sucesso")}
          </li>
          <li>
            <span className={s.amostra} style={{ background: "var(--dfy-error)" }} />
            {t("erro")}
          </li>
        </ul>
        <details>
          <summary>{t("tabelaDias")}</summary>
          <div className={s.tabelaRolavel}>
            <table className={s.tabela}>
              <thead>
                <tr>
                  <th scope="col">{t("dia")}</th>
                  <th scope="col" className={s.num}>
                    {t("sucesso")}
                  </th>
                  <th scope="col" className={s.num}>
                    {t("erro")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...dados.porDia].reverse().map((d) => (
                  <tr key={d.dia}>
                    <td>{d.dia}</td>
                    <td className={s.num}>{nf.format(d.sucesso)}</td>
                    <td className={s.num}>{nf.format(d.erro)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Card>
      <Card titulo={t("errosPorCodigo")}>
        {dados.errosPorCodigo.length === 0 ? (
          <p className={s.mudo}>{t("nenhumErro")}</p>
        ) : (
          <table className={s.tabela}>
            <thead>
              <tr>
                <th scope="col">{t("codigo")}</th>
                <th scope="col" className={s.num}>
                  {t("total")}
                </th>
              </tr>
            </thead>
            <tbody>
              {dados.errosPorCodigo.map((e) => (
                <tr key={e.codigo}>
                  <td className={s.mono}>{e.codigo}</td>
                  <td className={s.num}>{nf.format(e.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Card titulo={t("maioresOrgs")}>
        {dados.maioresOrgs.length === 0 ? (
          <p className={s.mudo}>{t("nenhumUso")}</p>
        ) : (
          <div className={s.tabelaRolavel}>
            <table className={s.tabela}>
              <thead>
                <tr>
                  <th scope="col">{t("org")}</th>
                  <th scope="col" className={s.num}>
                    {t("usado")}
                  </th>
                  <th scope="col" className={s.num}>
                    {t("limite")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {dados.maioresOrgs.map((o) => (
                  <tr key={o.orgId}>
                    <td>{o.nome}</td>
                    <td className={s.num}>{nf.format(o.usado)}</td>
                    <td className={s.num}>{nf.format(o.limite)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
