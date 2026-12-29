import type { captureRequestError } from "@sentry/nextjs";
import { serverDsn } from "@/lib/observability/sentry-options";

export async function register() {
  if (!serverDsn()) return;
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./sentry.server.config");
  if (process.env.NEXT_RUNTIME === "edge") await import("./sentry.edge.config");
}

/**
 * Next llama a este hook recién desde la versión 15. En la 14 los errores de RSC,
 * route handlers y middleware los capturan los wrappers de withSentryConfig, y los
 * tags de ruta los pone beforeSend. Al subir de versión, el SDK no los duplica.
 */
export async function onRequestError(...args: Parameters<typeof captureRequestError>) {
  if (!serverDsn()) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
}
