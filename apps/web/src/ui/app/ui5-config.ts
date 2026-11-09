// Importado só por ui5-init.ts (que vem primeiro em todo módulo UI5): a configuração precisa existir antes do boot do UI5
// (que ocorre quando o primeiro componente é registrado). Só roda no navegador.
import { setDefaultFontLoading } from "@ui5/webcomponents-base/dist/config/Fonts.js";
import { setTheme } from "@ui5/webcomponents-base/dist/config/Theme.js";
import { temaUi5 } from "./tema";

// Não baixar a fonte padrão do UI5: a interface usa a pilha de fontes do sistema (`--dfy-font`).
setDefaultFontLoading(false);
if (typeof document !== "undefined") {
  void setTheme(temaUi5(document.documentElement.getAttribute("data-theme")));
}
