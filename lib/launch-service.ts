import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { currentLaunchWeek, compareWeeks } from "@/lib/launch-week";
import { isWeeklyLimitReached, launchAvailability, weeklyLaunchQuota, type LaunchAvailability, type LaunchSlot, type WeeklyQuota } from "@/lib/launch-limit";
import { faviconToPersist, hiResFaviconUrl } from "@/lib/favicon";
import { parseLaunchSort, sortLaunches, type LaunchSort } from "@/lib/launch-sort";

export type { LaunchSort };
export { parseLaunchSort };

export interface LaunchFeedItem {
  id: string;
  blockId: string;
  userId: string;
  title: string;
  description: string;
  imageUrl: string;
  /** Always resolved, whatever imageMode says. "" only without a valid link or icon. */
  faviconUrl: string;
  link: string;
  stack: string[];
  status: string | null;
  launch: { total: number; live: number; submitted: number } | null;
  upvoteCount: number;
  featured: boolean;
  launchedAt: string;
  user: {
    username: string;
    name: string;
    image: string | null;
    pro: boolean;
    builderScore: number;
  };
}

function isMissingTable(err: any): boolean {
  return !!err && (err.code === "42P01" || /relation .* does not exist/i.test(err.message || ""));
}

type LaunchRow = {
  id: string;
  block_id: string;
  user_id: string;
  upvote_count: number | null;
  featured: boolean | null;
  launched_at: string;
};

async function hydrateLaunches(
  rows: LaunchRow[],
  viewerId?: string | null,
): Promise<{ launches: LaunchFeedItem[]; votedIds: string[] }> {
  if (!rows.length) return { launches: [], votedIds: [] };

  const db = createServiceRoleClient();
  const blockIds = rows.map((r) => r.block_id);
  const userIds = Array.from(new Set(rows.map((r) => r.user_id)));

  const [{ data: blocks, error: blocksError }, { data: profiles, error: profilesError }] = await Promise.all([
    db.from("blocks").select("id, data").in("id", blockIds),
    db
      .from("profiles")
      .select("id, username, name, image, subscription_tier, pro_since, builder_score")
      .in("id", userIds),
  ]);
  if (blocksError) throw blocksError;
  if (profilesError) throw profilesError;

  const blockById = new Map((blocks || []).map((b: any) => [b.id, b]));
  const profById = new Map((profiles || []).map((p: any) => [p.id, p]));

  let votedIds: string[] = [];
  if (viewerId) {
    const { data: votes, error: votesError } = await db
      .from("project_upvotes")
      .select("project_launch_id")
      .eq("voter_id", viewerId)
      .in("project_launch_id", rows.map((r) => r.id));
    if (votesError) throw votesError;
    votedIds = (votes || []).map((v: any) => v.project_launch_id);
  }

  const items = rows
    .map((r): LaunchFeedItem | null => {
      const b = blockById.get(r.block_id);
      const p = profById.get(r.user_id);
      if (!b || !p) return null;
      const d = b.data || {};
      const faviconUrl = hiResFaviconUrl(d.link, d.faviconUrl);
      return {
        id: r.id,
        blockId: r.block_id,
        userId: r.user_id,
        title: d.title || "Proyecto",
        description: d.description || "",
        imageUrl: d.imageMode === "favicon" ? faviconUrl : d.imageUrl || "",
        faviconUrl,
        link: d.link || "",
        stack: Array.isArray(d.stack) ? d.stack : [],
        status: d.status || null,
        launch: d.launch || null,
        upvoteCount: r.upvote_count || 0,
        featured: !!r.featured,
        launchedAt: r.launched_at,
        user: {
          username: p.username,
          name: p.name || p.username,
          image: p.image || null,
          pro: p.subscription_tier === "pro" || !!p.pro_since,
          builderScore: p.builder_score || 0,
        },
      };
    })
    .filter((x): x is LaunchFeedItem => x !== null);

  return { launches: items, votedIds };
}

/** All launches, ranked, plus which the viewer has upvoted. */
export async function getLaunches(
  sort: LaunchSort = "trending",
  viewerId?: string | null,
): Promise<{ launches: LaunchFeedItem[]; votedIds: string[] }> {
  const db = createServiceRoleClient();

  const { data: rows, error } = await db
    .from("project_launches")
    .select("id, block_id, user_id, upvote_count, featured, launched_at");

  if (error) throw error;
  if (!rows || rows.length === 0) return { launches: [], votedIds: [] };

  const hydrated = await hydrateLaunches(rows as LaunchRow[], viewerId);
  return { launches: sortLaunches(hydrated.launches, sort), votedIds: hydrated.votedIds };
}

/** Launches by id, in no particular order. */
export async function getLaunchesByIds(ids: string[]): Promise<LaunchFeedItem[]> {
  if (!ids.length) return [];
  const { data: rows, error } = await createServiceRoleClient()
    .from("project_launches")
    .select("id, block_id, user_id, upvote_count, featured, launched_at")
    .in("id", ids);
  if (error) throw error;
  return (await hydrateLaunches((rows || []) as LaunchRow[])).launches;
}

/** All launches for a given week, ranked, plus which the viewer has upvoted. */
export async function getWeekLaunches(
  week: string,
  viewerId?: string | null
): Promise<{ launches: LaunchFeedItem[]; votedIds: string[] }> {
  const db = createServiceRoleClient();

  const { data: rows, error } = await db
    .from("project_launches")
    .select("id, block_id, user_id, upvote_count, featured, launched_at")
    .eq("launch_week", week);

  if (error) throw error;
  if (!rows || rows.length === 0) return { launches: [], votedIds: [] };

  const hydrated = await hydrateLaunches(rows as LaunchRow[], viewerId);
  hydrated.launches.sort(
    (a, b) =>
      Number(b.featured) - Number(a.featured) ||
      b.upvoteCount - a.upvoteCount ||
      (b.launch?.live || 0) - (a.launch?.live || 0) ||
      b.user.builderScore - a.user.builderScore ||
      (b.launchedAt > a.launchedAt ? 1 : -1)
  );
  return hydrated;
}

export interface MonthLaunchHighlight {
  title: string;
  username: string;
  upvoteCount: number;
}

/** Top launched products in a calendar month, for the monthly digest. */
export async function getMonthTopLaunches(
  startIso: string,
  endIso: string,
  limit = 5,
): Promise<MonthLaunchHighlight[]> {
  const db = createServiceRoleClient();
  const { data: rows, error } = await db
    .from("project_launches")
    .select("id, block_id, user_id, upvote_count, featured, launched_at")
    .gte("launched_at", startIso)
    .lte("launched_at", endIso);
  if (error) throw error;
  if (!rows || rows.length === 0) return [];

  const hydrated = await hydrateLaunches(rows as LaunchRow[]);
  return sortLaunches(hydrated.launches, "top")
    .slice(0, limit)
    .map((item) => ({
      title: item.title,
      username: item.user.username,
      upvoteCount: item.upvoteCount,
    }));
}

/** Los lanzamientos de un builder desde `week` en adelante (Pro puede tener programados). */
async function getLaunchSlots(userId: string, week: string): Promise<LaunchSlot[]> {
  const { data, error } = await createServiceRoleClient()
    .from("project_launches")
    .select("id, launch_week, launched_at")
    .eq("user_id", userId)
    .gte("launch_week", week);
  if (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }
  return (data || []) as LaunchSlot[];
}

/** El plan que cuenta para lanzar: el trial y el Pro por referidos no cambian el cupo. */
export async function getLaunchPlanIsPro(userId: string): Promise<boolean> {
  const { data } = await createServiceRoleClient()
    .from("profiles")
    .select("subscription_tier, pro_since")
    .eq("id", userId)
    .maybeSingle();
  return data?.subscription_tier === "pro" || !!data?.pro_since;
}

/** El lugar semanal del builder en Build of the Week, para que la UI lo sepa de entrada. */
export async function getWeeklyQuota(userId: string, week = currentLaunchWeek()): Promise<WeeklyQuota> {
  const [launches, isPro] = await Promise.all([getLaunchSlots(userId, week), getLaunchPlanIsPro(userId)]);
  return weeklyLaunchQuota(launches, { week, isPro });
}

export interface LaunchStatus extends LaunchAvailability {
  weeklyQuota: WeeklyQuota;
  isPro: boolean;
  /** El build que ocupa el lugar, para mostrarlo en vez de un formulario que va a fallar. */
  launch: Pick<LaunchFeedItem, "id" | "title" | "link" | "faviconUrl" | "upvoteCount"> | null;
  /** Cada proyecto entra una sola vez: estos ya no se pueden volver a postular. */
  launchedBlockIds: string[];
}

/** Todo lo que el flujo de postulación necesita saber antes de mostrar un formulario. */
export async function getLaunchStatus(userId: string, now = new Date()): Promise<LaunchStatus> {
  const [{ data, error }, isPro] = await Promise.all([
    createServiceRoleClient()
      .from("project_launches")
      .select("id, block_id, launch_week, launched_at")
      .eq("user_id", userId),
    getLaunchPlanIsPro(userId),
  ]);
  if (error && !isMissingTable(error)) throw error;

  const launches = (data || []) as (LaunchSlot & { block_id: string })[];
  const availability = launchAvailability(launches, { isPro, now });
  const [existing] = availability.existingLaunchId ? await getLaunchesByIds([availability.existingLaunchId]) : [];
  return {
    ...availability,
    weeklyQuota: weeklyLaunchQuota(launches, { week: currentLaunchWeek(now), isPro }),
    isPro,
    launch: existing
      ? {
          id: existing.id,
          title: existing.title,
          link: existing.link,
          faviconUrl: existing.faviconUrl,
          upvoteCount: existing.upvoteCount,
        }
      : null,
    launchedBlockIds: launches.map((launch) => launch.block_id),
  };
}

export type CreateLaunchResult =
  | { ok: true; launchId: string }
  | { ok: false; error: "weekly_limit"; quota: WeeklyQuota }
  | {
      ok: false;
      error: "not_owner" | "no_link" | "already_launched" | "monthly_limit" | "missing_table";
    };

/** Create a launch row for a project block. Week stays on the row for sponsors/history. */
export async function createLaunch(
  blockId: string,
  userId: string,
  week: string,
  isPro: boolean
): Promise<CreateLaunchResult> {
  const db = createServiceRoleClient();

  const { data: block, error: be } = await db
    .from("blocks")
    .select("id, user_id, type, data")
    .eq("id", blockId)
    .single();
  if (be || !block) return { ok: false, error: "not_owner" };
  if (block.user_id !== userId || block.type !== "project") return { ok: false, error: "not_owner" };

  const link = (block.data?.link || "").trim();
  if (!/^https?:\/\//i.test(link)) return { ok: false, error: "no_link" };

  const { data: existing, error: existingError } = await db
    .from("project_launches")
    .select("id")
    .eq("block_id", blockId)
    .limit(1);
  if (existingError && !isMissingTable(existingError)) throw existingError;
  if (existing && existing.length > 0) return { ok: false, error: "already_launched" };

  // Build of the Week: 1 product per builder per week, on every plan.
  const quota = weeklyLaunchQuota(await getLaunchSlots(userId, week), { week, isPro });
  if (isWeeklyLimitReached(quota)) return { ok: false, error: "weekly_limit", quota };

  // Free tier: also 1 launch per calendar month (any project).
  if (!isPro) {
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const { count, error: ce } = await db
      .from("project_launches")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("launched_at", monthStart);
    if (!ce && (count || 0) >= 1) return { ok: false, error: "monthly_limit" };
  }

  const scheduled = compareWeeks(week, currentLaunchWeek()) > 0;

  const { data: inserted, error } = await db
    .from("project_launches")
    .insert({ block_id: blockId, user_id: userId, launch_week: week, scheduled, featured: isPro })
    .select("id")
    .single();

  if (error) {
    if (isMissingTable(error)) return { ok: false, error: "missing_table" };
    if (error.code === "23505") return { ok: false, error: "already_launched" };
    throw error;
  }

  // Best effort: the feed resolves the favicon at render anyway.
  const faviconUrl = block.data.faviconUrl ? "" : faviconToPersist({ link });
  if (faviconUrl) {
    const { error: faviconError } = await db
      .from("blocks")
      .update({ data: { ...block.data, faviconUrl } })
      .eq("id", blockId)
      .eq("user_id", userId);
    if (faviconError) console.error("createLaunch: favicon not saved:", faviconError.message);
  }

  return { ok: true, launchId: inserted.id };
}

export interface LaunchBadge {
  state: "live" | "featured";
  title: string;
  upvotes: number;
  week: string;
  closeDays: number;
}

/** Badge data for a launched project block. Always live on the evergreen hunt. */
export async function getLaunchBadge(blockId: string): Promise<LaunchBadge | null> {
  const db = createServiceRoleClient();

  const { data: rows, error } = await db
    .from("project_launches")
    .select("launch_week, upvote_count")
    .eq("block_id", blockId)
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
