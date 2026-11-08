import type { MetadataRoute } from "next";
import { obterSiteUrl } from "../server/deps";

export default function robots(): MetadataRoute.Robots {
  const site = obterSiteUrl();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api", "/*/app", "/*/admin"] }],
    sitemap: `${site}/sitemap.xml`,
    host: site,
  };
}
