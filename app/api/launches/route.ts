import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { currentLaunchWeek, compareWeeks, launchWeekStart } from "@/lib/launch-week";
import { WEEKLY_LAUNCH_LIMIT_CODE, weeklyLimitMessage } from "@/lib/launch-limit";
import { getLaunches, createLaunch, getLaunchPlanIsPro, getWeeklyQuota, parseLaunchSort } from "@/lib/launch-service";
import { getWeekSponsor } from "@/lib/sponsor-bookings";

export const dynamic = "force-dynamic";

// GET /api/launches?sort=trending|top|new — evergreen Builders Hunt feed.
// Signed-in viewers also get `weeklyQuota`: their Build of the Week slot.
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const sort = parseLaunchSort(searchParams.get("sort"));
  const week = currentLaunchWeek();

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const [{ launches, votedIds }, sponsor, weeklyQuota] = await Promise.all([
      getLaunches(sort, user?.id || null),
      getWeekSponsor(week).catch((error) => {
        console.error("[launches] sponsor lookup failed:", error);
        return null;
      }),
      user
        ? getWeeklyQuota(user.id, week).catch((error) => {
            console.error("[launches] quota lookup failed:", error);
            return null;
          })
        : null,
    ]);
    return NextResponse.json({
      sort,
      week,
      launches,
      votedIds,
      ...(sponsor ? { sponsor } : {}),
      ...(weeklyQuota ? { weeklyQuota } : {}),
    });
  } catch (e) {
    console.error("[launches] feed error:", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

// POST /api/launches  { blockId, week? } — launch a project into Builders Hunt.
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

  const cur = currentLaunchWeek();
  const week = body.week || cur;
  // compareWeeks returns 0 for garbage, so an unchecked week would count as the
  // current one, land in its own bucket and skip the weekly limit.
  if (typeof week !== "string" || !launchWeekStart(week)) {
    return NextResponse.json({ error: "invalid_week" }, { status: 400 });
  }
  const cmp = compareWeeks(week, cur);
  if (cmp < 0) return NextResponse.json({ error: "past_week" }, { status: 400 });
  if (cmp > 0 && !isPro) {
    return NextResponse.json({ error: "pro_required_to_schedule" }, { status: 403 });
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
    return NextResponse.json({ ok: true, launchId: result.launchId, week });
  } catch (e) {
    console.error("[launches] create error:", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
