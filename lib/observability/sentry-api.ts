import { AsyncLocalStorage } from "node:async_hooks";
import { serverDsn } from "./sentry-options";
import { apiTags, isAuthStatus, parseApiTransaction, type ApiContext } from "./sentry-scrub";

// Errores de API en Sentry, identificados por ruta, método y status. Sin DSN nada
// de esto carga el SDK, y con DSN nunca tira ni cambia la respuesta.

type RouteInfo = Pick<ApiContext, "route" | "method">;

export const API_REPORT_WINDOW_MS = 60_000;

/** El request en curso dentro de withApiMonitoring. */
const currentRequest = new AsyncLocalStorage<RouteInfo & { captured: boolean }>();
const windows = new Map<string, { startedAt: number; suppressed: number }>();

/** 401 y 403 no son excepciones, y un 5xx devuelto a mano tampoco: se reportan como mensaje. */
export function shouldReportStatus(status: number): boolean {
  return isAuthStatus(status) || status >= 500;
}

/**
 * Un evento por ruta, método y status por minuto en cada instancia. Devuelve
 * cuántos se callaron desde el anterior, o null si este también se calla.
 */
export function claimReport(key: string, now = Date.now()): number | null {
  const last = windows.get(key);
  if (last && now - last.startedAt < API_REPORT_WINDOW_MS) {
    last.suppressed += 1;
    return null;
  }
  windows.set(key, { startedAt: now, suppressed: 0 });
  return last?.suppressed ?? 0;
}

/** Reporta una excepción atrapada por el handler. Adentro de withApiMonitoring la ruta sale sola. */
export async function captureApiError(error: unknown, context: Partial<ApiContext> = {}): Promise<void> {
  if (!serverDsn()) return;
  try {
    const request = currentRequest.getStore();
    if (request) request.captured = true;
    const Sentry = await import("@sentry/nextjs");
    const tags = apiTags({
      route: context.route ?? request?.route ?? "unknown",
      method: context.method ?? request?.method ?? "unknown",
      status: context.status ?? 500,
    });
    Sentry.withScope((scope) => {
      scope.setTags(tags);
      Sentry.captureException(error instanceof Error ? error : toError(error));
    });
  } catch {
    // El monitoreo no puede romper la ruta que monitorea.
  }
}

/** Supabase devuelve errores que son objetos planos. */
function toError(error: unknown): Error {
  const { message, code } = (error && typeof error === "object" ? error : { message: error }) as {
    message?: unknown;
    code?: unknown;
  };
  return new Error(`${code ? `[${String(code)}] ` : ""}${String(message ?? "Unknown error")}`);
}

/** Reporta una respuesta 401, 403 o 5xx que no vino de una excepción. */
export async function reportApiResponse(status: number, { route, method }: RouteInfo): Promise<void> {
  if (!serverDsn() || !shouldReportStatus(status)) return;
  try {
    const tags = apiTags({ route, method, status });
    const label = `${status} ${tags["api.method"]} ${tags["api.route"]}`;
    const suppressed = claimReport(label);
    if (suppressed === null) return;
    const Sentry = await import("@sentry/nextjs");
    Sentry.withScope((scope) => {
      scope.setTags(tags);
      scope.setLevel(isAuthStatus(status) ? "warning" : "error");
      scope.setFingerprint(["api-response", label]);
      scope.setExtra("suppressed_since_last", suppressed);
      Sentry.captureMessage(`API ${label}`);
    });
  } catch {
    // Ídem captureApiError.
  }
}

/**
 * Para helpers que rechazan sin conocer su ruta (getAdminClient). La sabe el
 * wrapper que pone el SDK en cada route handler.
 */
export async function reportCurrentApiResponse(status: number): Promise<void> {
  if (!serverDsn()) return;
  try {
    const Sentry = await import("@sentry/nextjs");
    const api = parseApiTransaction(Sentry.getCurrentScope().getScopeData().transactionName);
    if (api) await reportApiResponse(status, api);
  } catch {
    // Ídem captureApiError.
  }
}

/** Envuelve un route handler: reporta sus 401, 403 y 5xx y devuelve la misma respuesta. */
export function withApiMonitoring<Args extends unknown[], Res extends Response>(
  info: RouteInfo,
  handler: (...args: Args) => Promise<Res>
): (...args: Args) => Promise<Res> {
  return (...args) => {
    if (!serverDsn()) return handler(...args);
    const request = { ...info, captured: false };
    return currentRequest.run(request, async () => {
      const response = await handler(...args);
      // Si captureApiError ya mandó el error con su stack, el mensaje sería un duplicado.
      if (!request.captured || isAuthStatus(response.status)) await reportApiResponse(response.status, info);
      return response;
    });
  };
}

/** Next 14 no instrumenta las server actions: cada una se envuelve a mano. */
export async function withActionMonitoring<T>(name: string, action: () => T | Promise<T>): Promise<T> {
  if (!serverDsn()) return action();
  const Sentry = await import("@sentry/nextjs");
  return Sentry.withServerActionInstrumentation(name, async () => action());
}
