import { renderFinished } from "@ui5/webcomponents-base/dist/Render.js";
import { afterAll, afterEach } from "vitest";

// Componentes UI5 (ex.: Popover) agendam trabalho em `renderFinished().then(...)`, que pode rodar depois que o
// teste terminou. Se o jsdom for desmontado antes, surge "window is not defined" como erro não tratado (flaky no CI).
// Pelo padrão `stack` do Vitest, este afterEach roda por último (depois do `cleanup` de cada arquivo): drenamos as
// renderizações pendentes enquanto o `window` ainda existe.
async function drenarUi5(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await renderFinished();
    await new Promise((r) => setTimeout(r, 10));
  }
}

afterEach(drenarUi5);
afterAll(drenarUi5);
