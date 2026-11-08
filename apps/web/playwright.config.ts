import { defineConfig, devices } from "@playwright/test";

// Se E2E_BASE_URL estiver definida, os testes rodam contra esse deploy e nenhum servidor local é iniciado.
// Sem ela, sobe-se um build de produção local (pelos scripts do pacote, nunca `next` direto).
// E2E_SKIP_BUILD=1 reaproveita o build existente em .next (só `start`).
const baseUrlExterna = process.env["E2E_BASE_URL"]?.replace(/\/+$/, "");
const porta = Number(process.env["E2E_PORT"] ?? 3100);
const baseURL = baseUrlExterna ?? `http://localhost:${porta}`;
const comando = process.env["E2E_SKIP_BUILD"]
  ? "pnpm --filter @danfy/web start"
  : "pnpm --filter @danfy/web build && pnpm --filter @danfy/web start";

export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  // Goldens dependem de SO e de fontes: cada plataforma tem a sua pasta (win32, linux, darwin).
  // Os de Linux (CI) são gerados no próprio CI com --update-snapshots; ver README (seção E2E).
  snapshotPathTemplate: "{testDir}/__screenshots__/{platform}/{testFileName}/{arg}{ext}",
  timeout: 60_000,
  expect: { timeout: 10_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  fullyParallel: false,
  workers: 1,
  retries: process.env["CI"] ? 1 : 0,
  reporter: process.env["CI"] ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    // Traces gravam senhas, TOTP, XML enviado e telas logadas: desligados, salvo E2E_TRACE=1 (só local).
    trace: process.env["E2E_TRACE"] === "1" && !process.env["CI"] ? "retain-on-failure" : "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  ...(baseUrlExterna
    ? {}
    : {
        webServer: {
          command: comando,
          url: `${baseURL}/pt`,
          timeout: 15 * 60_000,
          reuseExistingServer: !process.env["CI"],
          env: { PORT: String(porta), NEXT_TELEMETRY_DISABLED: "1" },
          stdout: "ignore",
          stderr: "pipe",
        },
      }),
});
