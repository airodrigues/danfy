"use client";

import { useState } from "react";
import { proximoTema, THEME_COOKIE, type Theme } from "../tokens";

const UM_ANO = 60 * 60 * 24 * 365;

function resolver(tema: Theme): "light" | "dark" {
  if (tema !== "system") return tema;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function ThemeToggle({
  initial,
  label,
  names,
}: {
  initial: Theme;
  label: string;
  /** Rótulos traduzidos de cada tema; opcional. */
  names?: Record<Theme, string>;
}) {
  const [tema, setTema] = useState<Theme>(initial);

  function alternar() {
    const novo = proximoTema(tema);
    document.cookie = `${THEME_COOKIE}=${novo}; max-age=${UM_ANO}; path=/; SameSite=Lax`;
    document.documentElement.setAttribute("data-theme", resolver(novo));
    setTema(novo);
  }

  const atual = names?.[tema] ?? tema;
  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={`${label}: ${atual}`}
      data-theme-mode={tema}
      style={{
        background: "var(--dfy-surface)",
        color: "var(--dfy-text)",
        border: "1px solid var(--dfy-border)",
        borderRadius: "var(--dfy-radius-s)",
        padding: "var(--dfy-space-2) var(--dfy-space-3)",
        cursor: "pointer",
        font: "inherit",
      }}
    >
      {atual}
    </button>
  );
}
