import { isPiiKey, isSecretKey } from "@/lib/observability/pii";

/** Los eventos de Mixpanel y sus propiedades: solo ids internos, enums y booleanos. */
export type MixpanelEvents = {
  signup: { method: "github" | "email" | "other" };
  profile_published: { has_github: boolean; has_linktree: boolean; referred: boolean };
  project_published: {
    launch_id: string;
    project_id: string;
    launch_week: string;
    scheduled: boolean;
    plan: "pro" | "free";
    source: "web" | "mcp";
  };
  vote_cast:
    | { contest: "builders_hunt"; launch_id: string; week: string }
    | { contest: "builder_of_the_week"; target_profile_id: string; week: string; changed_vote: boolean };
};

export type MixpanelEvent = keyof MixpanelEvents;

type SafeValue = string | number | boolean;

/**
 * Segunda barrera por si algo esquiva los tipos: descarta claves personales o
 * secretas, objetos, y textos que sean un email, una URL o un path.
 */
export function safeProps(props: Record<string, unknown>): Record<string, SafeValue> {
  const safe: Record<string, SafeValue> = {};
  for (const [key, value] of Object.entries(props)) {
    if (isPiiKey(key) || isSecretKey(key)) continue;
    if (typeof value === "string" ? /@|\//.test(value) : typeof value !== "number" && typeof value !== "boolean") continue;
    safe[key] = value as SafeValue;
  }
  return safe;
}
