import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { compareWeeks, currentLaunchWeek, hasLaunchWeekStarted, launchWeekStartsAt, nextLaunchWeek } from "@/lib/launch-week";
import { launchLiveAt, launchQuotas, weeklyLaunchQuota, type LaunchQuotas, type LaunchSlot, type WeeklyQuota } from "@/lib/launch-limit";
import { resolveProjectIcon } from "@/lib/brand-logo-storage";
import { faviconToPersist, hiResFaviconUrl, isAutomaticIcon, isStoredLogo } from "@/lib/favicon";
import { parseLaunchSort, sortLaunches, type LaunchSort } from "@/lib/launch-sort";
import { addOwnVote } from "@/lib/launch-votes";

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
  /** Cuándo se empezó a ver. Un agendado no envejece antes de su lunes. */
  launchedAt: string;
  launchWeek: string;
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
  launch_week: string;
};

const LAUNCH_COLUMNS = "id, block_id, user_id, upvote_count, featured, launched_at, launch_week";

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
        launchedAt: launchLiveAt(r),
        launchWeek: r.launch_week,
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

/**
 * El feed público de una semana, ordenado, más lo que ya votó quien mira. Una
 * semana que todavía no arrancó vuelve vacía: los agendados no se muestran.
 */
export async function getLaunches(
  week: string,
  sort: LaunchSort = "trending",
  viewerId?: string | null,
): Promise<{ launches: LaunchFeedItem[]; votedIds: string[] }> {
  if (!hasLaunchWeekStarted(week)) return { launches: [], votedIds: [] };
  const db = createServiceRoleClient();

  const { data: rows, error } = await db
    .from("project_launches")
    .select(LAUNCH_COLUMNS)
    .eq("launch_week", week);

  if (error) throw error;
  if (!rows || rows.length === 0) return { launches: [], votedIds: [] };

  const hydrated = await hydrateLaunches(rows as LaunchRow[], viewerId);
  return { launches: sortLaunches(hydrated.launches, sort), votedIds: hydrated.votedIds };
}

/** La semana de un lanzamiento. null si no existe o si todavía no arrancó. */
export async function getStartedLaunchWeek(launchId: string): Promise<string | null> {
  const { data, error } = await createServiceRoleClient()
    .from("project_launches")
    .select("launch_week")
    .eq("id", launchId)
    .maybeSingle();
  if (error) throw error;
  return data && hasLaunchWeekStarted(data.launch_week) ? data.launch_week : null;
}

export interface LaunchCalendar {
  /** Las semanas con lanzamientos, de la más nueva a la más vieja, hasta la que está en curso. */
  weeks: { week: string; count: number }[];
  /** Cuántos hay agendados para la próxima semana. Solo la cantidad: no se adelanta quiénes son. */
  scheduledNextWeek: number;
}

export async function getLaunchCalendar(now = new Date()): Promise<LaunchCalendar> {
  const next = nextLaunchWeek(now);
  const { data, error } = await createServiceRoleClient()
    .from("project_launches")
    .select("launch_week")
    .lte("launch_week", next)
    .order("launch_week", { ascending: false });
  if (error) throw error;

  const counts = new Map<string, number>();
  for (const { launch_week } of data || []) counts.set(launch_week, (counts.get(launch_week) || 0) + 1);
  return {
    weeks: Array.from(counts, ([week, count]) => ({ week, count })).filter(({ week }) => hasLaunchWeekStarted(week, now)),
    scheduledNextWeek: counts.get(next) || 0,
  };
}

/** Launches by id, in no particular order. */
export async function getLaunchesByIds(ids: string[]): Promise<LaunchFeedItem[]> {
  if (!ids.length) return [];
  const { data: rows, error } = await createServiceRoleClient()
    .from("project_launches")
    .select(LAUNCH_COLUMNS)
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
    .select(LAUNCH_COLUMNS)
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
    .select(LAUNCH_COLUMNS)
    .gte("launched_at", startIso)
    .lte("launched_at", endIso)
    .lte("launch_week", currentLaunchWeek());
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

/** Todos los lanzamientos de un builder, también los agendados. */
async function getLaunchSlots(userId: string): Promise<(LaunchSlot & { block_id: string })[]> {
  const { data, error } = await createServiceRoleClient()
    .from("project_launches")
    .select("id, block_id, launch_week, launched_at")
    .eq("user_id", userId);
  if (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }
  return data || [];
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

/** Los lugares del builder en esta semana y en la próxima, para que la UI los sepa de entrada. */
export async function getLaunchQuotas(userId: string, now = new Date()): Promise<LaunchQuotas> {
  const [launches, isPro] = await Promise.all([getLaunchSlots(userId), getLaunchPlanIsPro(userId)]);
  return launchQuotas(launches, { isPro, now });
}

/** El build que ocupa un lugar, para mostrárselo a su dueño aunque todavía no sea público. */
export type SlotLaunch = Pick<LaunchFeedItem, "id" | "title" | "link" | "faviconUrl" | "upvoteCount"> & {
  /** Lunes en que se publica. null si ya se ve. */
  scheduledFor: string | null;
};

export type SlotStatus = WeeklyQuota & { launch: SlotLaunch | null };

export interface LaunchStatus {
  isPro: boolean;
  weeklyQuota: SlotStatus;
  nextWeekQuota: SlotStatus;
  /** Cada proyecto entra una sola vez: estos ya no se pueden volver a postular. */
  launchedBlockIds: string[];
}

/** Todo lo que el flujo de postulación necesita saber antes de mostrar un formulario. */
export async function getLaunchStatus(userId: string, now = new Date()): Promise<LaunchStatus> {
  const [launches, isPro] = await Promise.all([getLaunchSlots(userId), getLaunchPlanIsPro(userId)]);
  const { weeklyQuota, nextWeekQuota } = launchQuotas(launches, { isPro, now });
  const ids = [weeklyQuota.existingLaunchId, nextWeekQuota.existingLaunchId].filter((id): id is string => !!id);
  const existing = new Map((await getLaunchesByIds(Array.from(new Set(ids)))).map((launch) => [launch.id, launch]));

  const withLaunch = (quota: WeeklyQuota): SlotStatus => {
    const launch = existing.get(quota.existingLaunchId ?? "");
    const started = !!launch && hasLaunchWeekStarted(launch.launchWeek, now);
    return {
      ...quota,
      launch: launch
        ? {
            id: launch.id,
            title: launch.title,
            link: launch.link,
            faviconUrl: launch.faviconUrl,
            // El voto propio de un agendado ya está guardado, pero no cuenta hasta su lunes.
            upvoteCount: started ? launch.upvoteCount : 0,
            scheduledFor: started ? null : launchWeekStartsAt(launch.launchWeek),
          }
        : null,
    };
  };
  return {
    isPro,
    weeklyQuota: withLaunch(weeklyQuota),
    nextWeekQuota: withLaunch(nextWeekQuota),
    launchedBlockIds: launches.map((launch) => launch.block_id),
  };
}

/**
 * Best effort: the launch already exists and the feed resolves an icon at render
 * anyway. An icon the builder chose stays as is.
 */
async function saveLaunchIcon(
  db: ReturnType<typeof createServiceRoleClient>,
  blockId: string,
  userId: string,
  data: { link: string; faviconUrl?: string },
  resolveIcon: typeof resolveProjectIcon,
) {
  const current = (data.faviconUrl || "").trim();
  if (!isAutomaticIcon(current, data.link) || isStoredLogo(current)) return;
  try {
    const link = data.link.trim();
    const faviconUrl = (await resolveIcon(link, userId, current)) || current || faviconToPersist({ link });
    if (!faviconUrl || faviconUrl === current) return;

    // Looking for the logo takes seconds: read again so an edit made meanwhile isn't lost.
    const { data: fresh, error: readError } = await db
      .from("blocks")
      .select("data")
      .eq("id", blockId)
      .eq("user_id", userId)
      .single();
    if (readError) throw readError;
    if ((fresh.data?.faviconUrl || "").trim() !== current || fresh.data?.link !== data.link) return;
    const { error } = await db
      .from("blocks")
      .update({ data: { ...fresh.data, faviconUrl } })
      .eq("id", blockId)
      .eq("user_id", userId);
    if (error) throw error;
  } catch (error: any) {
    console.error("createLaunch: favicon not saved:", error?.message);
  }
}

export type CreateLaunchResult =
  | { ok: true; launchId: string }
  | { ok: false; error: "weekly_limit"; quota: WeeklyQuota }
  | {
      ok: false;
      error: "not_owner" | "no_link" | "already_launched" | "monthly_limit" | "missing_table";
    };

/** El índice de 20261228150000_weekly_builders_hunt_scheduling.sql. */
const USER_WEEK_INDEX = "uq_project_launches_user_week";

/**
 * Create a launch row for a project block. `week` is the target week: the
 * current one goes live now, a later one stays hidden until its Monday. The
 * builder's own vote is added here, so the API and the MCP both get it.
 */
export async function createLaunch(
  blockId: string,
  userId: string,
  week: string,
  isPro: boolean,
  resolveIcon: typeof resolveProjectIcon = resolveProjectIcon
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

  // 1 product per builder per target week on every plan, plus 1 per month on Free.
  const readQuota = async () => weeklyLaunchQuota(await getLaunchSlots(userId), { week, isPro });
  const quota = await readQuota();
  if (quota.blockedBy === "weekly_limit") return { ok: false, error: "weekly_limit", quota };
  if (quota.blockedBy === "monthly_limit") return { ok: false, error: "monthly_limit" };

  // launched_at is when it goes live, so a scheduled launch neither ages nor
  // uses up a month before its Monday. `scheduled` only records how it was
  // created: visibility always comes from launch_week.
  const scheduled = compareWeeks(week, currentLaunchWeek()) > 0;

  const { data: inserted, error } = await db
    .from("project_launches")
    .insert({
      block_id: blockId,
      user_id: userId,
      launch_week: week,
      scheduled,
      featured: isPro,
      ...(scheduled ? { launched_at: quota.startsAt } : {}),
    })
    .select("id")
    .single();

  if (error) {
    if (isMissingTable(error)) return { ok: false, error: "missing_table" };
    if (error.code === "23505" && error.message?.includes(USER_WEEK_INDEX)) {
      // Dos pedidos a la vez: el otro llegó primero.
      return { ok: false, error: "weekly_limit", quota: await readQuota() };
    }
    if (error.code === "23505") return { ok: false, error: "already_launched" };
    throw error;
  }

  // Antes que el logo, que puede tardar segundos.
  await addOwnVote(db, inserted.id, userId);
  await saveLaunchIcon(db, blockId, userId, block.data, resolveIcon);

  return { ok: true, launchId: inserted.id };
}
