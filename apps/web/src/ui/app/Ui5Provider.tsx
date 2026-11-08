"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { AppShellProps } from "./AppShell";
import { Esqueleto } from "./Esqueleto";

function Carregando() {
  const t = useTranslations("App");
  return <Esqueleto rotulo={t("carregando")} />;
}

// UI5 só no navegador (a área logada não tem SEO): nada dele entra no render do servidor.
const Raiz = dynamic(() => import("./Ui5Raiz"), { ssr: false, loading: () => <Carregando /> });

export function Ui5Provider(
  props: Omit<AppShellProps, "children"> & { locale: string; children: ReactNode },
) {
  return <Raiz {...props} />;
}
