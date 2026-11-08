import type { Instrumentation } from "next";

// Sentry só é inicializado com DSN; sem ele nada é carregado.
export async function register(): Promise<void> {
  if (!(process.env["SENTRY_DSN"] ?? "").trim()) return;
  if (process.env["NEXT_RUNTIME"] === "nodejs") await import("../sentry.server.config");
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!(process.env["SENTRY_DSN"] ?? "").trim()) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
};
