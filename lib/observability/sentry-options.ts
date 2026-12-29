import type { ExhaustiveDataCollection } from "@sentry/nextjs";
import { beforeSend, beforeSendTransaction } from "./sentry-scrub";

/** DSN del servidor y del edge. Vacío = Sentry apagado. */
export function serverDsn(): string | undefined {
  return process.env.SENTRY_DSN?.trim() || clientDsn();
}

/** DSN del navegador. El nombre va literal para que Next lo reemplace en el build. */
export function clientDsn(): string | undefined {
  return process.env.NEXT_PUBLIC_SENTRY_DSN?.trim() || undefined;
}

// El SDK v11 reemplazó `sendDefaultPii: false` por esto, y sin configurar
// recolecta todo (IP, cookies, headers, bodies). El `satisfies` hace fallar el
// typecheck si una versión nueva suma una categoría.
const dataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { allow: ["content-type", "user-agent"] }, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  hostName: false,
  stackFrameVariables: false,
  frameContextLines: 5,
} satisfies ExhaustiveDataCollection;

/** Opciones comunes a cliente, servidor y edge. Solo errores: sin tracing ni replay. */
export function sentryOptions(dsn: string | undefined) {
  return {
    dsn,
    enabled: !!dsn,
    dataCollection,
    beforeSend,
    // Solo corre si alguien prende tracing. Con el modo "stream" (default) el SDK la ignora.
    traceLifecycle: "static" as const,
    beforeSendTransaction,
    // Sin esto el SDK agrega headers de trace a los pedidos a Supabase, Lemon, etc.
    tracePropagationTargets: [],
  };
}
