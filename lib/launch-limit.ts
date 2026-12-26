import { addWeeks, currentLaunchWeek, launchWeekStart } from "@/lib/launch-week";

// Build of the Week es una competencia semanal: cada builder participa con un
// producto por semana. La semana es la misma `launch_week` ISO (lunes a domingo,
// UTC) que ya guarda cada lanzamiento. Todo puro: lo usan la API, el MCP y la UI.

export const WEEKLY_LAUNCH_LIMIT = 1;
export const WEEKLY_LAUNCH_LIMIT_CODE = "WEEKLY_LAUNCH_LIMIT";

/** Lo que hace falta saber de un lanzamiento para calcular el cupo. */
export type LaunchSlot = { id: string; launch_week: string; launched_at: string };

export type WeeklyQuota = {
  used: number;
  limit: number;
  launchWeek: string;
  /** Cuándo puede volver a lanzar (ISO, UTC). null si tiene el lugar libre. */
  nextAvailableAt: string | null;
  existingLaunchId: string | null;
};

/** Lunes 00:00 UTC en que arranca una launch_week. */
function weekStartsAt(week: string): Date {
  return new Date(`${launchWeekStart(week)}T00:00:00.000Z`);
}

/** Free tiene además un lanzamiento por mes calendario: se libera el 1 del mes siguiente. */
function monthlyResetAt(launchedAt: string): Date {
  const date = new Date(launchedAt);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
}

/**
 * Estado del lugar semanal de un builder. `launches` son sus lanzamientos de
 * `week` en adelante: Pro puede programar, así que la semana siguiente puede
 * estar tomada y hay que buscar la primera libre.
 */
export function weeklyLaunchQuota(
  launches: LaunchSlot[],
  { week = currentLaunchWeek(), isPro }: { week?: string; isPro: boolean },
): WeeklyQuota {
  const inWeek = launches.filter((launch) => launch.launch_week === week);
  const base = { used: inWeek.length, limit: WEEKLY_LAUNCH_LIMIT, launchWeek: week };
  if (inWeek.length < WEEKLY_LAUNCH_LIMIT) return { ...base, nextAvailableAt: null, existingLaunchId: null };

  const taken = new Set(launches.map((launch) => launch.launch_week));
  let nextWeek = addWeeks(week, 1);
  while (taken.has(nextWeek)) nextWeek = addWeeks(nextWeek, 1);
  let next = weekStartsAt(nextWeek);
  if (!isPro) {
    // Prometerle el lunes a alguien que recién puede el 1 sería mentirle.
    const reset = monthlyResetAt(inWeek[0].launched_at);
    if (reset > next) next = reset;
  }
  return { ...base, nextAvailableAt: next.toISOString(), existingLaunchId: inWeek[0].id };
}

export function isWeeklyLimitReached(quota: WeeklyQuota): boolean {
  return quota.used >= quota.limit;
}

export type LaunchBlocker = "weekly_limit" | "monthly_limit";

export type LaunchAvailability = {
  /** El tope que frena la próxima postulación. null si puede postular ahora. */
  blockedBy: LaunchBlocker | null;
  nextAvailableAt: string | null;
  existingLaunchId: string | null;
};

/**
 * Si el builder puede postular ahora, con los mismos dos topes que aplica
 * createLaunch: 1 por semana para todos y, en Free, 1 por mes calendario.
 */
export function launchAvailability(
  launches: LaunchSlot[],
  { isPro, now = new Date() }: { isPro: boolean; now?: Date },
): LaunchAvailability {
  const quota = weeklyLaunchQuota(launches, { week: currentLaunchWeek(now), isPro });
  if (isWeeklyLimitReached(quota)) {
    return { blockedBy: "weekly_limit", nextAvailableAt: quota.nextAvailableAt, existingLaunchId: quota.existingLaunchId };
  }
  if (!isPro) {
    const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    const thisMonth = launches.find((launch) => Date.parse(launch.launched_at) >= monthStart);
    if (thisMonth) {
      return {
        blockedBy: "monthly_limit",
        nextAvailableAt: monthlyResetAt(thisMonth.launched_at).toISOString(),
        existingLaunchId: thisMonth.id,
      };
    }
  }
  return { blockedBy: null, nextAvailableAt: null, existingLaunchId: null };
}

/** "lunes 28 de diciembre" / "Monday, December 28". En UTC, como la semana. */
export function formatLaunchDate(iso: string, locale: string): string {
  const en = locale.startsWith("en");
  const text = new Date(iso).toLocaleDateString(en ? "en-US" : "es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  return en ? text : text.replace(",", "");
}

/** El mensaje para quien pega contra la API o el MCP. La UI arma el suyo con i18n. */
export function weeklyLimitMessage(quota: WeeklyQuota, now = new Date()): string {
  const which = quota.launchWeek === currentLaunchWeek(now) ? "esta semana" : "esa semana";
  const when = quota.nextAvailableAt
    ? ` Podés volver a lanzar el ${formatLaunchDate(quota.nextAvailableAt, "es")} (UTC).`
    : "";
  return `Build of the Week es una competencia semanal: 1 producto por builder por semana. Ya usaste tu lugar de ${which}.${when}`;
}
