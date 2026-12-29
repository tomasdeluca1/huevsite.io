import { safeProps, type MixpanelEvent, type MixpanelEvents } from "./events";

// Mixpanel en el navegador. Se suma a Umami y GA4 (lib/track.ts), no los reemplaza.
// Los eventos que confirma el servidor van por mixpanel-server.ts: no los repitas acá.

type Client = Pick<typeof import("mixpanel-browser/dist/mixpanel-core.cjs.js").default, "init" | "track" | "identify">;

let client: Promise<Client> | null = null;

/** Carga el SDK recién con el primer evento. Sin token no lo importa nunca. */
function loadClient(): Promise<Client> | null {
  // El nombre va literal para que Next lo reemplace en el build.
  const token = process.env.NEXT_PUBLIC_MIXPANEL_TOKEN?.trim();
  if (!token || typeof window === "undefined") return null;
  // "core" es el SDK sin grabación de sesiones.
  client ??= import("mixpanel-browser/dist/mixpanel-core.cjs.js").then(({ default: mixpanel }) => {
    mixpanel.init(token, {
      autocapture: false,
      track_pageview: false,
      ip: false,
      persistence: "localStorage",
      save_referrer: false,
      // La URL de un perfil lleva el username.
      property_blacklist: ["$current_url", "$referrer", "$initial_referrer"],
    });
    return mixpanel;
  });
  return client;
}

async function withClient(action: (mixpanel: Client) => void): Promise<void> {
  try {
    const mixpanel = await loadClient();
    if (mixpanel) action(mixpanel);
  } catch {
    // Un bloqueador o la red: medir no puede romper la página.
  }
}

export function track<E extends MixpanelEvent>(event: E, props: MixpanelEvents[E]): Promise<void> {
  return withClient((mixpanel) => mixpanel.track(event, safeProps(props)));
}

/** Solo el id interno de Supabase. Nunca un email ni un username. */
export function identify(userId: string): Promise<void> {
  return withClient((mixpanel) => {
    if (/^[0-9a-f-]{36}$/i.test(userId)) mixpanel.identify(userId);
  });
}
