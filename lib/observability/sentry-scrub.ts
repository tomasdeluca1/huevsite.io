import type { ErrorEvent, Event, NodeOptions } from "@sentry/nextjs";
import { isPiiKey, isSecretKey, redactText } from "./pii";
import { normalizeRoute } from "./routes";

type TransactionEvent = Parameters<NonNullable<NodeOptions["beforeSendTransaction"]>>[0];

// Último filtro antes de que un evento salga para Sentry. Un evento sirve por su
// stack, su ruta y su status: nada de quién lo sufrió, salvo el id interno.

const MAX_DEPTH = 6;
const SAFE_HEADERS = new Set(["accept", "content-length", "content-type", "user-agent"]);
const URL_KEY = /^(url|to|from|href|path|pathname|request_path|referrer|referer|http\.url|http\.target|url\.full|url\.path)$/i;
const QUERY_KEY = /query|fragment/i;
/** Contextos que arma el SDK: ahí `name` es el navegador o el runtime, no una persona. */
const SDK_CONTEXTS = new Set(["app", "browser", "cloud_resource", "culture", "device", "os", "react", "runtime", "trace"]);
/** Hosts propios, donde el path se puede llevar a su patrón de ruta. */
const OWN_HOST = /^(localhost|(www\.)?huevsite\.io|[\w-]+\.vercel\.app)(:\d+)?$/i;

/** Sin query ni hash. De un host ajeno el path puede ser un username: solo queda el de Supabase. */
export function scrubUrl(url: string): string {
  const absolute = /^([a-z][a-z\d+.-]*:\/\/)(?:[^/?#@]*@)?([^/?#]*)([^?#]*)/i.exec(url);
  if (!absolute) return url.startsWith("/") ? normalizeRoute(url) : redactText(url);
  const [, scheme, host, path] = absolute;
  if (path.includes("/_next/")) return scheme + host + path;
  if (OWN_HOST.test(host) || host.endsWith(".supabase.co")) {
    return scheme + host + (path && path !== "/" ? (OWN_HOST.test(host) ? normalizeRoute(path) : redactText(path)) : path);
  }
  return scheme + host;
}

export function scrubText(text: string): string {
  return redactText(text.replace(/https?:\/\/[^\s"'<>)\]]+/gi, scrubUrl));
}

function scrubValue(value: unknown, dropPiiKeys: boolean, depth = 0): unknown {
  if (typeof value === "string") return scrubText(value);
  if (!value || typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return "[truncated]";
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, dropPiiKeys, depth + 1));
  const clean: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (isSecretKey(key) || QUERY_KEY.test(key) || (dropPiiKeys && isPiiKey(key))) continue;
    clean[key] = typeof item === "string" && URL_KEY.test(key) ? scrubUrl(item) : scrubValue(item, dropPiiKeys, depth + 1);
  }
  return clean;
}

const scrubRecord = <T extends object>(record: T, dropPiiKeys = true) => scrubValue(record, dropPiiKeys) as T;

/** "GET /ana?x=1" y "/ana" quedan con su patrón de ruta. */
function scrubTransactionName(name: string): string {
  const match = /^([A-Z]+ )?(\/\S*)$/.exec(name);
  return match ? `${match[1] ?? ""}${normalizeRoute(match[2])}` : scrubText(name);
}

function scrubEvent<T extends Event>(event: T): T {
  const clean: T = { ...event };

  if (event.user) clean.user = event.user.id === undefined ? undefined : { id: event.user.id };
  delete clean.server_name;

  if (event.request) {
    const { url, method, headers } = event.request;
    clean.request = {
      ...(method ? { method } : {}),
      ...(url ? { url: scrubUrl(url) } : {}),
      headers: Object.fromEntries(
        Object.entries(headers ?? {})
          .filter(([name]) => SAFE_HEADERS.has(name.toLowerCase()))
          .map(([name, value]) => [name, scrubText(String(value))])
      ),
    };
  }

  if (event.transaction) clean.transaction = scrubTransactionName(event.transaction);
  if (event.message) clean.message = scrubText(event.message);
  if (event.logentry) clean.logentry = scrubRecord(event.logentry);
  if (event.extra) clean.extra = scrubRecord(event.extra);
  if (event.tags) clean.tags = scrubRecord(event.tags);
  if (event.contexts) {
    clean.contexts = Object.fromEntries(
      Object.entries(event.contexts).map(([name, context]) => [
        name,
        context && scrubRecord(context, !SDK_CONTEXTS.has(name)),
      ])
    );
  }
  if (event.breadcrumbs) {
    clean.breadcrumbs = event.breadcrumbs.map((crumb) => ({
      ...crumb,
      ...(crumb.message ? { message: scrubText(crumb.message) } : {}),
      ...(crumb.data ? { data: scrubRecord(crumb.data) } : {}),
    }));
  }
  if (event.exception?.values) {
    clean.exception = {
      ...event.exception,
      values: event.exception.values.map((exception) => ({
        ...exception,
        ...(exception.value ? { value: scrubText(exception.value) } : {}),
        ...(exception.stacktrace?.frames
          ? {
              stacktrace: {
                ...exception.stacktrace,
                frames: exception.stacktrace.frames.map(({ vars: _vars, ...frame }) => ({
                  ...frame,
                  ...(frame.filename && /^https?:/i.test(frame.filename) ? { filename: scrubUrl(frame.filename) } : {}),
                  ...(frame.abs_path && /^https?:/i.test(frame.abs_path) ? { abs_path: scrubUrl(frame.abs_path) } : {}),
                })),
              },
            }
          : {}),
      })),
    };
  }
  if (event.spans) {
    clean.spans = event.spans.map((span) => ({
      ...span,
      ...(span.description ? { description: scrubText(span.description.replace(/\?\S*/, "")) } : {}),
      data: scrubRecord(span.data),
    }));
  }
  return clean;
}

export type ApiContext = { route: string; method: string; status: number };

export const isAuthStatus = (status: number) => status === 401 || status === 403;

/** Los tags con los que se busca un error de API en Sentry. */
export function apiTags({ route, method, status }: ApiContext): Record<string, string | number | boolean> {
  return {
    "api.route": normalizeRoute(route),
    "api.method": method.toUpperCase(),
    "api.status": status,
    "http.status_code": status,
    ...(isAuthStatus(status) ? { "api.auth_error": true } : {}),
  };
}

/** Ruta y método de una transacción de route handler ("POST /api/blocks/[id]"). */
export function parseApiTransaction(transaction: string | undefined): { route: string; method: string } | null {
  const match = /^([A-Z]+) (\/\S*)$/.exec(transaction ?? "");
  return match ? { method: match[1], route: match[2] } : null;
}

/** Un error que se escapó de un route handler lo captura el SDK, sin nuestros tags: para el cliente fue un 500. */
function tagUnhandledApiError(event: ErrorEvent): ErrorEvent {
  if (event.tags?.["api.route"]) return event;
  const unhandled = event.exception?.values?.some(({ mechanism }) => mechanism?.handled === false);
  const api = parseApiTransaction(event.transaction);
  if (!unhandled || !api || !/^\/(api|auth|oauth)(\/|$)/.test(api.route)) return event;
  return { ...event, tags: { ...event.tags, ...apiTags({ ...api, status: 500 }) } };
}

// Si el filtro falla, el evento se pierde: antes eso que mandarlo sin filtrar.

export function beforeSend(event: ErrorEvent): ErrorEvent | null {
  try {
    return scrubEvent(tagUnhandledApiError(event));
  } catch {
    return null;
  }
}

export function beforeSendTransaction(event: TransactionEvent): TransactionEvent | null {
  try {
    return scrubEvent(event);
  } catch {
    return null;
  }
}
