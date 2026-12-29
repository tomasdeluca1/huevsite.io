import * as Sentry from "@sentry/nextjs";
import { clientDsn, sentryOptions } from "@/lib/observability/sentry-options";

// Next 14 no conoce este archivo: lo inyecta withSentryConfig, y next.config.js
// solo lo aplica si hay DSN. Sin DSN no llega nada de Sentry al navegador.
const dsn = clientDsn();
if (dsn) Sentry.init(sentryOptions(dsn));
