import {
  addWeeks,
  compareWeeks,
  currentLaunchWeek,
  launchWeekStart,
  launchWeekStartsAt,
  nextLaunchWeek,
} from "@/lib/launch-week";

// Build of the Week es una competencia semanal: cada builder participa con un
// producto por semana. La semana es la misma `launch_week` ISO (lunes a domingo,
// UTC) que ya guarda cada lanzamiento, y se puede postular para la que está en
// curso o agendar para la próxima. Todo puro: lo usan la API, el MCP y la UI.

export const WEEKLY_LAUNCH_LIMIT = 1;
export const WEEKLY_LAUNCH_LIMIT_CODE = "WEEKLY_LAUNCH_LIMIT";

/** Lo que hace falta saber de un lanzamiento para calcular el cupo. */
export type LaunchSlot = { id: string; launch_week: string; launched_at: string };

export type LaunchBlocker = "weekly_limit" | "monthly_limit";

/** El lugar de un builder en una semana: la que está en curso o la próxima. */
export type WeeklyQuota = {
  used: number;
  limit: number;
  launchWeek: string;
  /** Lunes 00:00 UTC en que arranca esa semana. */
  startsAt: string;
  /** El tope que le impide postular para esa semana. null si puede. */
  blockedBy: LaunchBlocker | null;
  /** La primera fecha con lugar libre (ISO, UTC). null si esta semana ya lo tiene. */
  nextAvailableAt: string | null;
  /** El lanzamiento que ocupa el lugar. */
  existingLaunchId: string | null;
};

/** Cuándo se empieza a ver: al postularlo o, si se agendó, el lunes de su semana. */
export function launchLiveAt(launch: Pick<LaunchSlot, "launch_week" | "launched_at">): string {
  const startsAt = launchWeekStartsAt(launch.launch_week);
  return startsAt && Date.parse(startsAt) > Date.parse(launch.launched_at) ? startsAt : launch.launched_at;
}

const monthOf = (date: string | Date) => new Date(date).toISOString().slice(0, 7);

/**
 * El tope que frena un lanzamiento que saldría en `at`, y quién lo ocupa. Free
 * tiene además 1 por mes calendario, que cuenta en el mes en que se ve: uno
 * agendado para el lunes 4 de enero usa el cupo de enero, no el de diciembre.
 */
function findBlocker(launches: LaunchSlot[], at: Date, isPro: boolean): { by: LaunchBlocker; launch: LaunchSlot } | null {
  const week = currentLaunchWeek(at);
  const sameWeek = launches.find((launch) => launch.launch_week === week);
  if (sameWeek) return { by: "weekly_limit", launch: sameWeek };
  const sameMonth = isPro ? undefined : launches.find((launch) => monthOf(launchLiveAt(launch)) === monthOf(at));
  return sameMonth ? { by: "monthly_limit", launch: sameMonth } : null;
}

/** Estado del lugar de un builder en `week`. `launches` son todos los suyos. */
export function weeklyLaunchQuota(
  launches: LaunchSlot[],
  { week, isPro, now = new Date() }: { week?: string; isPro: boolean; now?: Date },
): WeeklyQuota {
  const launchWeek = week ?? currentLaunchWeek(now);
  const startsAt = launchWeekStartsAt(launchWeek)!;
  let at = launchWeek === currentLaunchWeek(now) ? now : new Date(startsAt);
  const blocker = findBlocker(launches, at, isPro);

  // Prometerle el lunes a alguien que recién puede el 1 sería mentirle: se
  // avanza hasta la primera fecha que cumple los dos topes.
  for (let next = blocker; next; next = findBlocker(launches, at, isPro)) {
    at = next.by === "weekly_limit"
      ? new Date(launchWeekStartsAt(addWeeks(currentLaunchWeek(at), 1))!)
      : new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1));
  }

  return {
    used: launches.filter((launch) => launch.launch_week === launchWeek).length,
    limit: WEEKLY_LAUNCH_LIMIT,
    launchWeek,
    startsAt,
    blockedBy: blocker?.by ?? null,
    nextAvailableAt: blocker ? at.toISOString() : null,
    existingLaunchId: blocker?.launch.id ?? null,
  };
}

export type LaunchQuotas = { weeklyQuota: WeeklyQuota; nextWeekQuota: WeeklyQuota };

/** Los dos lugares que puede usar un builder: esta semana y la próxima. */
export function launchQuotas(launches: LaunchSlot[], { isPro, now = new Date() }: { isPro: boolean; now?: Date }): LaunchQuotas {
  return {
    weeklyQuota: weeklyLaunchQuota(launches, { isPro, now }),
    nextWeekQuota: weeklyLaunchQuota(launches, { week: nextLaunchWeek(now), isPro, now }),
  };
}

export type LaunchWeekError = "invalid_week" | "past_week" | "pro_required_to_schedule";

/**
 * Para qué semanas se puede postular: esta y la próxima, en todos los planes.
 * Más adelante sigue siendo Pro, como antes de abrir el agendado.
 */
export function launchWeekError(week: unknown, { isPro, now = new Date() }: { isPro: boolean; now?: Date }): LaunchWeekError | null {
  // compareWeeks da 0 con basura: sin este chequeo contaría como la semana en
  // curso, caería en un balde propio y se saltearía el límite.
  if (typeof week !== "string" || !launchWeekStart(week)) return "invalid_week";
  if (compareWeeks(week, currentLaunchWeek(now)) < 0) return "past_week";
  return compareWeeks(week, nextLaunchWeek(now)) > 0 && !isPro ? "pro_required_to_schedule" : null;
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
  const next = nextLaunchWeek(now);
  const which =
    quota.launchWeek === currentLaunchWeek(now) ? "esta semana" : quota.launchWeek === next ? "la próxima semana" : "esa semana";
  const when = quota.nextAvailableAt
    ? ` Tu próximo lugar libre es el ${formatLaunchDate(quota.nextAvailableAt, "es")} (UTC).`
    : "";
  const schedule = quota.nextAvailableAt === launchWeekStartsAt(next) ? ` Podés agendarlo desde ahora con week: "${next}".` : "";
  return `Build of the Week es una competencia semanal: 1 producto por builder por semana. Ya usaste tu lugar de ${which}.${when}${schedule}`;
}
