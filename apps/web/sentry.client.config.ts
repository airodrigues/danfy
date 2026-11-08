import * as Sentry from "@sentry/nextjs";
import { filtrarEventoSentry } from "./src/server/sentry-filtro";

// Só inicializa com DSN público definido (o valor é embutido no build).
const dsn = (process.env.NEXT_PUBLIC_SENTRY_DSN ?? "").trim();
if (dsn) {
  Sentry.init({
    dsn,
    tracesSampleRate: 0,
    beforeSend: (evento) => filtrarEventoSentry(evento as never) as typeof evento,
  });
}
