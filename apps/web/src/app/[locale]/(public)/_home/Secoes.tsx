import { Check, FileCheck2, ShieldCheck, Lock } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { SettingsPublicas } from "../../../../server/settings";
import { ButtonLink } from "../../../../ui/public/Button";
import { Card } from "../../../../ui/public/Card";
import { Faq } from "../../../../ui/public/Faq";
import s from "./home.module.css";

export async function Secoes({
  siteUrl,
  settings,
  faq,
}: {
  siteUrl: string;
  settings: SettingsPublicas;
  faq: { pergunta: string; resposta: string }[];
}) {
  const t = await getTranslations("Secoes");
  const porque = [
    [Lock, "porque1"],
    [ShieldCheck, "porque2"],
    [FileCheck2, "porque3"],
  ] as const;
  const passos = ["como1", "como2", "como3"] as const;

  return (
    <>
      <section id="privacidade" className={s.secao} aria-labelledby="sec-porque">
        <h2 id="sec-porque" className={s.h2}>
          {t("porqueTitulo")}
        </h2>
        <div className={s.grade3}>
          {porque.map(([Icone, chave]) => (
            <Card key={chave}>
              <Icone className={s.icone} size={22} aria-hidden="true" />
              <h3 className={s.h3}>{t(`${chave}Titulo`)}</h3>
              <p className={s.mut}>{t(`${chave}Texto`)}</p>
            </Card>
          ))}
        </div>
      </section>

      <section id="como-funciona" className={s.secao} aria-labelledby="sec-como">
        <h2 id="sec-como" className={s.h2}>
          {t("comoTitulo")}
        </h2>
        <ol className={`${s.grade3} ${s.passos}`}>
          {passos.map((chave, i) => (
            <li key={chave}>
              <Card>
                <span className={s.numeroPasso}>{i + 1}</span>
                <h3 className={s.h3}>{t(`${chave}Titulo`)}</h3>
                <p className={s.mut}>{t(`${chave}Texto`)}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section id="api" className={s.secao} aria-labelledby="sec-dev">
        <div className={s.grade2}>
          <div>
            <h2 id="sec-dev" className={s.h2}>
              {t("devTitulo")}
            </h2>
            <p className={s.mut}>{t("devTexto")}</p>
            <div className={s.conviteAcao}>
              <ButtonLink href="/docs/api" variante="secundario">
                {t("devAcao")}
              </ButtonLink>
            </div>
          </div>
          <pre className={s.codigo}>
            <code>{`curl -X POST ${siteUrl}/api/v1/danfse \\
  -H "Authorization: Bearer dfy_live_..." \\
  -F "xml=@nota.xml" -o DANFSe.pdf`}</code>
          </pre>
        </div>
      </section>

      <section id="planos" className={s.secao} aria-labelledby="sec-planos">
        <h2 id="sec-planos" className={s.h2}>
          {t("planosTitulo")}
        </h2>
        <Card>
          <div className={s.tabelaCaixa}>
            <table className={s.tabela}>
              <thead>
                <tr>
                  <th scope="col">{t("colRecurso")}</th>
                  <th scope="col">{t("colAnonimo")}</th>
                  <th scope="col">{t("colConta")}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{t("linhaGeracoes")}</th>
                  <td>{t("anonGeracoes", { n: settings.anon_limite_diario })}</td>
                  <td>{t("contaGeracoes", { n: settings.gratis_limite_mensal })}</td>
                </tr>
                <tr>
                  <th scope="row">{t("linhaHistorico")}</th>
                  <td aria-label="—">—</td>
                  <td>{t("contaHistorico", { dias: settings.retencao_dias })}</td>
                </tr>
                <tr>
                  <th scope="row">{t("linhaApi")}</th>
                  <td aria-label="—">—</td>
                  <td>
                    <Check size={16} aria-hidden="true" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      <section id="faq" className={s.secao} aria-labelledby="sec-faq">
        <h2 id="sec-faq" className={s.h2}>
          {t("faqTitulo")}
        </h2>
        <Faq itens={faq} />
      </section>

      <section className={s.faixa} aria-label={t("faixaTitulo")}>
        <strong className={s.faixaTitulo}>{t("faixaTitulo")}</strong>
        <ButtonLink href="/cadastro">{t("faixaAcao")}</ButtonLink>
      </section>
    </>
  );
}
