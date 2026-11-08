import type { Metadata } from "next";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { obterSiteUrl } from "../../../../../server/deps";
import { ButtonAnchor } from "../../../../../ui/public/Button";
import { ApiReference } from "./ApiReference";
import { montarLinhasErros } from "./dados";
import { montarExemplos, type Linguagem } from "./exemplos";
import s from "./docs.module.css";
import { TabelaErros } from "./TabelaErros";

const ROTULOS: Record<Linguagem, string> = {
  curl: "curl",
  node: "Node.js (fetch)",
  python: "Python (requests)",
  csharp: "C# (HttpClient)",
};
const LINGUAGENS: Linguagem[] = ["curl", "node", "python", "csharp"];

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Docs" });
  return { title: `${t("titulo")} | Danfy`, description: t("meta") };
}

export default async function DocsApi({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, messages] = await Promise.all([getTranslations("Docs"), getMessages({ locale })]);
  const m = messages as unknown as {
    erros: Record<string, { dica: string }>;
    Docs: { erroQuando: Record<string, string>; colunas: { codigo: string; http: string; quando: string; fazer: string } };
  };
  const linhas = montarLinhasErros(m.erros, m.Docs.erroQuando);
  const site = obterSiteUrl();
  const exemplos = montarExemplos(site);

  return (
    <div className={s.doc}>
      <h1 className={s.h1}>{t("titulo")}</h1>
      <p>{t("intro")}</p>
      <div className={s.acoes}>
        <ButtonAnchor href="/api/v1/openapi.json" download="danfy-openapi.json" variante="secundario">
          {t("baixarOpenapi")}
        </ButtonAnchor>
        <ButtonAnchor href="/api/v1/postman.json" download="danfy-postman.json" variante="secundario">
          {t("baixarPostman")}
        </ButtonAnchor>
      </div>

      <h2 className={s.h2} id="autenticacao">{t("authTitulo")}</h2>
      <p>{t("authTexto")}</p>

      <h2 className={s.h2} id="cotas">{t("cotasTitulo")}</h2>
      <p>{t("cotasTexto")}</p>

      <h2 className={s.h2} id="erros">{t("errosTitulo")}</h2>
      <p>{t("errosTexto")}</p>
      <TabelaErros linhas={linhas} colunas={m.Docs.colunas} />

      <h2 className={s.h2} id="exemplos">{t("exemplosTitulo")}</h2>
      <p className={s.mut}>{t("exemplosTexto")}</p>
      {(["multipart", "json"] as const).map((modo) => (
        <section key={modo}>
          <h3 className={s.h3}>{t(`${modo}Titulo`)}</h3>
          <p className={s.mut}>{t(`${modo}Texto`)}</p>
          {LINGUAGENS.map((lang, i) => (
            <details key={lang} className={s.abas} open={i === 0}>
              <summary>{ROTULOS[lang]}</summary>
              <pre className={s.codigo}>
                <code>{exemplos[modo][lang]}</code>
              </pre>
            </details>
          ))}
        </section>
      ))}

      <h2 className={s.h2} id="referencia">{t("referenciaTitulo")}</h2>
      <div className={s.referencia}>
        <ApiReference url="/api/v1/openapi.json" />
      </div>
    </div>
  );
}
