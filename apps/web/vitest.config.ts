import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Dois projetos: a UI roda em jsdom; servidor, banco e API rodam em node
// (PGlite, crypto e Request/Response nativos não devem passar pelo jsdom).
export default defineConfig({
  test: {
    globals: false,
    projects: [
      {
        plugins: [react()],
        test: {
          name: "ui",
          environment: "jsdom",
          // O import dinâmico de JSON no Vite devolve os dados em `default`; os Assets.js do UI5 esperam o
          // formato do webpack (o app usa webpack e não é afetado). As variantes -node desembrulham `default`.
          alias: [
            { find: /^@ui5\/webcomponents-react\/dist\/Assets\.js$/, replacement: "@ui5/webcomponents-react/dist/Assets-node.js" },
            { find: /^@ui5\/webcomponents-icons\/dist\/Assets\.js$/, replacement: "@ui5/webcomponents-icons/dist/Assets-node.js" },
          ],
          include: ["test/ui/**/*.test.{ts,tsx}"],
          setupFiles: ["test/ui/setup-ui5.ts"],
          server: { deps: { inline: ["next-intl"] } },
        },
      },
      {
        test: {
          name: "server",
          environment: "node",
          include: ["test/server/**/*.test.ts", "test/api/**/*.test.ts"],
          testTimeout: 30_000,
          hookTimeout: 60_000,
          server: { deps: { inline: ["next-intl"] } },
        },
      },
    ],
  },
});
