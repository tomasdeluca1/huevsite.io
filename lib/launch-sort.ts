export type LaunchSort = "trending" | "top" | "new";

export const FEATURED_PIN_MS = 7 * 24 * 60 * 60 * 1000;

export interface SortableLaunch {
  id: string;
  upvoteCount: number;
  featured: boolean;
  launchedAt: string;
}

export function parseLaunchSort(value: string | null | undefined): LaunchSort {
  if (value === "top" || value === "new" || value === "trending") return value;
  return "trending";
}

/** HN-style score: votes decay with age so a fresh launch can outrank a stale leader. */
export function trendingScore(upvoteCount: number, launchedAt: string, now = Date.now()): number {
  const launched = Date.parse(launchedAt);
  const ageHours = Number.isFinite(launched) ? Math.max(0, (now - launched) / 3_600_000) : 0;
  return (Math.max(0, upvoteCount) + 1) / Math.pow(ageHours + 2, 1.5);
}

export function isFeaturedPinned(launch: Pick<SortableLaunch, "featured" | "launchedAt">, now = Date.now()): boolean {
  if (!launch.featured) return false;
  const launched = Date.parse(launch.launchedAt);
  if (!Number.isFinite(launched)) return false;
  return now - launched < FEATURED_PIN_MS;
}

function launchedAtMs(value: string): number {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

export function sortLaunches<T extends SortableLaunch>(items: T[], sort: LaunchSort, now = Date.now()): T[] {
  const ranked = [...items];
  if (sort === "new") {
    ranked.sort((a, b) => launchedAtMs(b.launchedAt) - launchedAtMs(a.launchedAt) || b.upvoteCount - a.upvoteCount);
    return ranked;
  }
  if (sort === "top") {
    ranked.sort(
      (a, b) =>
        b.upvoteCount - a.upvoteCount || launchedAtMs(b.launchedAt) - launchedAtMs(a.launchedAt),
    );
    return ranked;
  }
  ranked.sort((a, b) => {
    const pin = Number(isFeaturedPinned(b, now)) - Number(isFeaturedPinned(a, now));
    if (pin) return pin;
    const score = trendingScore(b.upvoteCount, b.launchedAt, now) - trendingScore(a.upvoteCount, a.launchedAt, now);
    if (score) return score;
    return launchedAtMs(b.launchedAt) - launchedAtMs(a.launchedAt);
  });
  return ranked;
}
