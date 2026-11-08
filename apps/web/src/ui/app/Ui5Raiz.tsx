"use client";

// A configuração do UI5 precisa vir antes de qualquer componente (a ordem dos imports importa).
import "./ui5-config";
import "@ui5/webcomponents-react/dist/Assets.js";
import "@ui5/webcomponents-icons/dist/Assets.js";
import { setLanguage } from "@ui5/webcomponents-base/dist/config/Language.js";
import { setTheme } from "@ui5/webcomponents-base/dist/config/Theme.js";
import { ThemeProvider } from "@ui5/webcomponents-react/ThemeProvider";
import { useEffect, type ReactNode } from "react";
import { AppShell, type AppShellProps } from "./AppShell";
import s from "./app.module.css";
import { CLASSE_APP, folhaTemaUi5, temaUi5 } from "./tema";

export interface Ui5RaizProps extends Omit<AppShellProps, "children"> {
  locale: string;
  children: ReactNode;
}

export default function Ui5Raiz({ locale, children, ...shell }: Ui5RaizProps) {
  useEffect(() => {
    void setLanguage(locale);
  }, [locale]);

  // O tema base do UI5 acompanha data-theme (alterado pelo ThemeToggle).
  useEffect(() => {
    const html = document.documentElement;
    const aplicar = () => void setTheme(temaUi5(html.getAttribute("data-theme")));
    const obs = new MutationObserver(aplicar);
    obs.observe(html, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);

  return (
    <ThemeProvider>
      <style>{folhaTemaUi5()}</style>
      <div className={`${CLASSE_APP} ${s.raiz}`}>
        <AppShell {...shell}>{children}</AppShell>
      </div>
    </ThemeProvider>
  );
}
