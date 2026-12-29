import { currentLaunchWeek } from "@/lib/launch-week";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

// Separado de launch-service: la ruta del badge corre en edge, donde no entran sharp
// ni los módulos de Node que createLaunch usa para buscar el logo.

export interface LaunchBadge {
  state: "live" | "featured";
  title: string;
  upvotes: number;
  week: string;
  closeDays: number;
}

/** Badge data for a launched project block. null while it is only scheduled. */
export async function getLaunchBadge(blockId: string): Promise<LaunchBadge | null> {
  const db = createServiceRoleClient();

  const { data: rows, error } = await db
    .from("project_launches")
    .select("launch_week, upvote_count")
    .eq("block_id", blockId)
    .lte("launch_week", currentLaunchWeek())
    .order("launched_at", { ascending: false })
    .limit(1);
  if (error || !rows || rows.length === 0) return null;

  const r = rows[0];
  const { data: block } = await db.from("blocks").select("data").eq("id", blockId).maybeSingle();
  const title = ((block?.data as any)?.title as string) || "Proyecto";

  return {
    state: "live",
    title,
    upvotes: r.upvote_count || 0,
    week: r.launch_week,
    closeDays: 0,
  };
}
