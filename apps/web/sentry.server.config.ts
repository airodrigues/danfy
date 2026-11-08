import * as Sentry from "@sentry/nextjs";
import { filtrarEventoSentry } from "./src/server/sentry-filtro";

// Carregado por instrumentation.ts apenas quando SENTRY_DSN existe.
Sentry.init({
  dsn: process.env["SENTRY_DSN"],
  tracesSampleRate: 0,
  beforeSend: (evento) => filtrarEventoSentry(evento as never) as typeof evento,
});
