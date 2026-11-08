import type { Metadata } from "next";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { headers } from "next/headers";
import { obterSiteUrl, obterTurnstileSiteKey } from "../../../server/deps";
import { lerSettingsPublicas } from "../../../server/settings/publicas";
import { Hero } from "./_home/Hero";
import { montarJsonLd, serializarJsonLd } from "./_home/jsonld";
import { Secoes } from "./_home/Secoes";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  const site = obterSiteUrl();
  // O arquivo opengraph-image.tsx fica na raiz de app/, fora do layout [locale]: a URL é declarada aqui.
  const imagem = `${site}/opengraph-image`;
  return {
    title: t("title"),
    description: t("description"),
    alternates: {
      canonical: `${site}/${locale}`,
      languages: { pt: `${site}/pt`, en: `${site}/en`, "x-default": `${site}/pt` },
    },
    openGraph: {
      type: "website",
      siteName: "Danfy",
      title: t("title"),
      description: t("description"),
      url: `${site}/${locale}`,
      locale: locale === "pt" ? "pt_BR" : "en_US",
      images: [{ url: imagem, width: 1200, height: 630, alt: "Danfy" }],
    },
    twitter: { card: "summary_large_image", title: t("title"), description: t("description"), images: [imagem] },
  };
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [messages, settings, nonce] = await Promise.all([
    getMessages({ locale }),
    lerSettingsPublicas(),
    headers().then((h) => h.get("x-nonce") ?? undefined),
  ]);
  const siteUrl = obterSiteUrl();
  const faqMsgs = (messages as unknown as { faq: Record<string, { pergunta: string; resposta: string }> }).faq;
  const jsonLd = montarJsonLd({
    locale,
    siteUrl,
    messages: messages as unknown as Parameters<typeof montarJsonLd>[0]["messages"],
  });
  const siteKey = obterTurnstileSiteKey();

  return (
    <>
      <script
        type="application/ld+json"
        {...(nonce ? { nonce } : {})}
        dangerouslySetInnerHTML={{ __html: serializarJsonLd(jsonLd) }}
      />
      <Hero maxBytes={settings.xml_tamanho_max} {...(siteKey ? { siteKey } : {})} />
      <Secoes siteUrl={siteUrl} settings={settings} faq={Object.values(faqMsgs)} />
    </>
  );
}
