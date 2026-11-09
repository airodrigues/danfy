// Define o idioma do UI5 a partir de <html lang> ANTES de qualquer componente ser registrado, e DEPOIS dos
// Assets (os carregadores de idioma precisam existir, senão o UI5 cai na CDN). Sem isto, o setLanguage do
// Ui5Raiz (num efeito, mais tarde) re-renderiza componentes cujos textos ainda estão carregando e o ShellBar
// quebra com "Cannot read properties of undefined (reading 'getText')". Importado só por ui5-init.ts.
import { setLanguage } from "@ui5/webcomponents-base/dist/config/Language.js";

if (typeof document !== "undefined") {
  const lang = document.documentElement.lang;
  if (lang) void setLanguage(lang);
}
