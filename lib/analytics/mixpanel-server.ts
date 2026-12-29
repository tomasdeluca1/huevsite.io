import { waitUntil } from "@vercel/functions";
import { safeProps, type MixpanelEvent, type MixpanelEvents } from "./events";

// Sin módulos de Node: lib/launch-service.ts también corre en edge.

// ip=0: la IP sería la de Vercel, y no queremos ninguna.
const ENDPOINT = "https://api.mixpanel.com/track?ip=0";

type Options = {
  /** Cuándo pasó. Por defecto, ahora. */
  time?: Date;
  /** Mixpanel descarta un evento con el mismo nombre, usuario, hora e id. Hasta 36 letras, números o guiones. */
  insertId?: string;
};

async function send(token: string, event: string, userId: string, props: Record<string, unknown>, options: Options) {
  try {
    const time = (options.time ?? new Date()).getTime();
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/plain" },
      body: JSON.stringify([
        {
          event,
          properties: {
            ...safeProps(props),
            token,
            distinct_id: userId,
            time,
            ...(options.insertId ? { $insert_id: options.insertId } : {}),
          },
        },
      ]),
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) console.error(`[mixpanel] ${event}: HTTP ${response.status}`);
  } catch {
    console.error(`[mixpanel] ${event}: request failed`);
  }
}

/**
 * Manda un evento desde el servidor sin demorar la respuesta. `userId` es el id
 * interno. Sin token no hace nada, y nunca tira.
 */
export function trackServer<E extends MixpanelEvent>(
  event: E,
  userId: string,
  props: MixpanelEvents[E],
  options: Options = {}
): void {
  const token = process.env.MIXPANEL_TOKEN?.trim() || process.env.NEXT_PUBLIC_MIXPANEL_TOKEN?.trim();
  if (!token) return;
  const task = send(token, event, userId, props, options);
  try {
    waitUntil(task);
  } catch {
    void task;
  }
}

type AuthUser = {
  id: string;
  created_at?: string;
  confirmed_at?: string;
  last_sign_in_at?: string;
  app_metadata?: { provider?: string };
};

const FIRST_SIGN_IN_WINDOW_MS = 5 * 60_000;

/**
 * El callback de auth corre en cada login. El primero es el que pasa junto con la
 * confirmación de la cuenta: con magic link la fila existe desde que se pide el
 * mail, por eso no alcanza con `created_at`.
 */
export function firstSignInAt(user: AuthUser): Date | null {
  const confirmed = Date.parse(user.confirmed_at ?? user.created_at ?? "");
  const lastSignIn = Date.parse(user.last_sign_in_at ?? "");
  if (Number.isNaN(confirmed) || Number.isNaN(lastSignIn)) return null;
  return Math.abs(lastSignIn - confirmed) < FIRST_SIGN_IN_WINDOW_MS ? new Date(confirmed) : null;
}

/** Trackea el registro si este login es el primero. */
export function trackSignup(user: AuthUser): void {
  const time = firstSignInAt(user);
  if (!time) return;
  const provider = user.app_metadata?.provider;
  // Misma hora y mismo id: dos logins seguidos cuentan como un solo registro.
  trackServer(
    "signup",
    user.id,
    { method: provider === "github" || provider === "email" ? provider : "other" },
    { time, insertId: user.id }
  );
}
