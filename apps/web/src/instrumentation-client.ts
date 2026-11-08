// Sentry no navegador: só entra no bundle quando o DSN público existe no build (o `if` é eliminado sem ele).
if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  void import("../sentry.client.config");
}
