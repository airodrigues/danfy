export const THEME_COOKIE = "danfy-theme";
export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

export function parseTheme(valor: string | undefined | null): Theme {
  return THEMES.find((t) => t === valor) ?? "system";
}

/** Próximo tema no ciclo light, dark, system, light. */
export function proximoTema(atual: Theme): Theme {
  const i = THEMES.indexOf(atual);
  return THEMES[(i + 1) % THEMES.length] as Theme;
}

/** Nomes das custom properties definidas em tokens.css. */
export const TOKENS = [
  "--dfy-bg",
  "--dfy-surface",
  "--dfy-primary",
  "--dfy-on-primary",
  "--dfy-primary-soft",
  "--dfy-text",
  "--dfy-muted",
  "--dfy-border",
  "--dfy-success",
  "--dfy-success-soft",
  "--dfy-error",
  "--dfy-error-soft",
  "--dfy-radius-s",
  "--dfy-radius-m",
  "--dfy-radius-l",
  "--dfy-shadow-1",
  "--dfy-shadow-2",
  "--dfy-space-1",
  "--dfy-space-2",
  "--dfy-space-3",
  "--dfy-space-4",
  "--dfy-space-5",
  "--dfy-space-6",
  "--dfy-space-7",
  "--dfy-space-8",
  "--dfy-font",
] as const;
