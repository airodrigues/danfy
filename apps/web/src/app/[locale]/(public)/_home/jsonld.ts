interface Mensagens {
  SoftwareApp: { nome: string; descricao: string };
  faq: Record<string, { pergunta: string; resposta: string }>;
}

/** JSON-LD da home: SoftwareApplication + FAQPage (as mesmas perguntas exibidas no Faq). */
export function montarJsonLd({
  locale,
  siteUrl,
  messages,
}: {
  locale: string;
  siteUrl: string;
  messages: Mensagens;
}) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication" as const,
        name: messages.SoftwareApp.nome,
        description: messages.SoftwareApp.descricao,
        url: `${siteUrl}/${locale}`,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        inLanguage: locale,
        offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" },
      },
      {
        "@type": "FAQPage" as const,
        mainEntity: Object.values(messages.faq).map((q) => ({
          "@type": "Question",
          name: q.pergunta,
          acceptedAnswer: { "@type": "Answer", text: q.resposta },
        })),
      },
    ],
  };
}

/** Serialização segura para dentro de <script>: impede o fechamento prematuro da tag. */
export function serializarJsonLd(dados: unknown): string {
  return JSON.stringify(dados).replace(/</g, "\\u003c");
}
