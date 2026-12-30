import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { compareWeeks, currentLaunchWeek, hasLaunchWeekStarted, launchWeekStartsAt, nextLaunchWeek } from "@/lib/launch-week";
import { WEEKLY_LAUNCH_LIMIT_CODE, launchWeekError, weeklyLimitMessage } from "@/lib/launch-limit";
import {
  createLaunch,
  getLaunchCalendar,
  getLaunches,
  getLaunchPlanIsPro,
  getLaunchQuotas,
  getStartedLaunchWeek,
  parseLaunchSort,
} from "@/lib/launch-service";
import { parseLaunchShareParams } from "@/lib/launch-share";
import { featuredFallback } from "@/lib/featured-fallback";
import { getLocale } from "@/lib/locale";
import { getWeekSponsor } from "@/lib/sponsor-bookings";

export const dynamic = "force-dynamic";
// POST busca el logo del producto en su sitio.
export const maxDuration = 30;

/** Un dato que acompaña al feed: si falla, el feed sale igual sin él. */
function optional<T>(label: string, promise: Promise<T>): Promise<T | null> {
  return promise.catch((error) => {
    console.error(`[launches] ${label} lookup failed:`, error);
    return null;
  });
}

// GET /api/launches?sort=trending|top|new&week=YYYY-Wxx&launch=<id>: el feed de
// una semana de Builders Hunt. Sin parámetros, la que está en curso. `launch`
// (los links compartidos) abre la semana de ese lanzamiento. Una semana futura o
// inválida cae en la actual: los agendados nunca salen de acá, solo su cantidad.
// Signed-in viewers also get their slots: `weeklyQuota` and `nextWeekQuota`.
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const sort = parseLaunchSort(searchParams.get("sort"));
  const shared = parseLaunchShareParams(searchParams.get("launch"), searchParams.get("week"));
  const currentWeek = currentLaunchWeek();
  const nextWeek = nextLaunchWeek();

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const sharedWeek = shared.launchId ? await optional("shared launch", getStartedLaunchWeek(shared.launchId)) : null;
    const requestedWeek = sharedWeek ?? shared.week;
    const week = requestedWeek && hasLaunchWeekStarted(requestedWeek) ? requestedWeek : currentWeek;

    // La reserva paga manda. El fallback entra solo si la lectura salió bien y no
    // había ninguna: si falla, `optional` deja el lugar vacío antes que tapar una.
    const getFeatured = async () =>
      (await getWeekSponsor(currentWeek)) ?? (week === currentWeek ? featuredFallback(week, await getLocale()) : null);

    const [{ launches, votedIds }, calendar, sponsor, quotas] = await Promise.all([
      getLaunches(week, sort, user?.id || null),
      optional("calendar", getLaunchCalendar()),
      optional("sponsor", getFeatured()),
      user ? optional("quota", getLaunchQuotas(user.id)) : null,
    ]);
    return NextResponse.json({
      sort,
      week,
      currentWeek,
      weeks: calendar?.weeks ?? [],
      nextWeek: { week: nextWeek, startsAt: launchWeekStartsAt(nextWeek), scheduledCount: calendar?.scheduledNextWeek ?? 0 },
      launches,
      votedIds,
      ...(sponsor ? { sponsor } : {}),
      ...quotas,
    });
  } catch (e) {
    console.error("[launches] feed error:", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

// POST /api/launches  { blockId, week? }: launch a project into Builders Hunt,
// this week (default) or next week, when it goes live by itself on Monday.
// One product per builder per launch_week: the second one gets a 429.
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: { blockId?: string; week?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!body.blockId) return NextResponse.json({ error: "missing_block" }, { status: 400 });

  const isPro = await getLaunchPlanIsPro(user.id);

  const week = body.week || currentLaunchWeek();
  const weekError = launchWeekError(week, { isPro });
  if (weekError) {
    return NextResponse.json({ error: weekError }, { status: weekError === "pro_required_to_schedule" ? 403 : 400 });
  }

  try {
    const result = await createLaunch(body.blockId, user.id, week, isPro);
    if (!result.ok && result.error === "weekly_limit") {
      const { launchWeek, nextAvailableAt, existingLaunchId } = result.quota;
      return NextResponse.json(
        { error: weeklyLimitMessage(result.quota), code: WEEKLY_LAUNCH_LIMIT_CODE, launchWeek, nextAvailableAt, existingLaunchId },
        { status: 429 },
      );
    }
    if (!result.ok) {
      const status =
        result.error === "already_launched"
          ? 409
          : result.error === "not_owner" || result.error === "monthly_limit"
            ? 403
            : 400;
      return NextResponse.json({ error: result.error }, { status });
    }
    const scheduled = compareWeeks(week, currentLaunchWeek()) > 0;
    return NextResponse.json({ ok: true, launchId: result.launchId, week, scheduled, startsAt: launchWeekStartsAt(week) });
  } catch (e) {
    console.error("[launches] create error:", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
