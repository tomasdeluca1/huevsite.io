import * as Sentry from "@sentry/nextjs";
import { sentryOptions, serverDsn } from "@/lib/observability/sentry-options";

Sentry.init(sentryOptions(serverDsn()));
