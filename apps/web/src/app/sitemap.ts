import type { MetadataRoute } from "next";
import { routing } from "../i18n/routing";
import { obterSiteUrl } from "../server/deps";

// Só as páginas públicas indexáveis (entrar/cadastro ficam de fora de propósito).
const PAGINAS = ["/", "/docs/api", "/privacidade", "/termos"] as const;

function caminho(pagina: (typeof PAGINAS)[number], locale: (typeof routing.locales)[number]): string {
  const p = routing.pathnames[pagina];
  const traduzido = typeof p === "string" ? p : p[locale];
  return `/${locale}${traduzido === "/" ? "" : traduzido}`;
}

export default function sitemap(): MetadataRoute.Sitemap {
  const site = obterSiteUrl();
  return PAGINAS.flatMap((pagina) => {
    const languages = Object.fromEntries(
      routing.locales.map((l) => [l, `${site}${caminho(pagina, l)}`]),
    );
    return routing.locales.map((l) => ({
      url: `${site}${caminho(pagina, l)}`,
      changeFrequency: "monthly" as const,
      priority: pagina === "/" ? 1 : 0.6,
      alternates: { languages },
    }));
  });
}
