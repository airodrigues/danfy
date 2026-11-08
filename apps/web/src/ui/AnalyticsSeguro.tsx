"use client";

import { Analytics } from "@vercel/analytics/next";
import { limparEventoAnalytics } from "./analytics-url";

/** Client Component: funções não atravessam a fronteira servidor/cliente, por isso o `beforeSend` mora aqui. */
export function AnalyticsSeguro() {
  return <Analytics beforeSend={limparEventoAnalytics} />;
}
