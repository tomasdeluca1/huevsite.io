import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getLaunchesByIds, type LaunchFeedItem } from "@/lib/launch-service";
import { safeHref } from "@/lib/safe-url";

// Build of the Week: el lanzamiento de Builders Hunt que ganó cada semana.
// La tarjeta "Build of the Week" de /feed es un sponsor y no sale de acá.

export interface BuildWinnerItem {
  week: string;
  launchId: string;
  title: string;
  description: string;
  /** "" si el builder no cargó un link navegable. */
  link: string;
  faviconUrl: string;
  upvoteCount: number;
  username: string;
  name: string;
  image: string | null;
}

/** La tabla no existe: 42P01 desde Postgres, PGRST205 desde el schema cache de PostgREST. */
export function isMissingBuildWinnersTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /build_of_the_week_winners.*(does not exist|schema cache)/i.test(error.message || "")
  );
}

/** Más votado primero; con los mismos votos, el que se lanzó antes. */
export function rankByVotes<T extends Pick<LaunchFeedItem, "upvoteCount" | "launchedAt">>(launches: T[]): T[] {
  return [...launches].sort(
    (a, b) => b.upvoteCount - a.upvoteCount || Date.parse(a.launchedAt) - Date.parse(b.launchedAt),
  );
}

/** Todos los Build of the Week, del más nuevo al más viejo. [] si falta la migración o falla la consulta. */
export async function getAllBuildWinners(): Promise<BuildWinnerItem[]> {
  try {
    const { data, error } = await createServiceRoleClient()
      .from("build_of_the_week_winners")
      .select("week, project_launch_id")
      .order("week", { ascending: false });
    if (error) {
      if (!isMissingBuildWinnersTable(error)) console.error("getAllBuildWinners:", error);
      return [];
    }
    const launches = await getLaunchesByIds((data || []).map((row) => row.project_launch_id));
    const byId = new Map(launches.map((launch) => [launch.id, launch]));
    return (data || []).flatMap((row) => {
      const launch = byId.get(row.project_launch_id);
      if (!launch?.user.username) return [];
      return [{
        week: row.week,
        launchId: launch.id,
        title: launch.title,
        description: launch.description,
        link: safeHref(launch.link, ""),
        faviconUrl: launch.faviconUrl,
        upvoteCount: launch.upvoteCount,
        username: launch.user.username,
        name: launch.user.name,
        image: launch.user.image,
      }];
    });
  } catch (error) {
    console.error("getAllBuildWinners exception:", error);
    return [];
  }
}
