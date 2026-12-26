import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getWeekLaunches } from "@/lib/launch-service";
import { addWeeks, compareWeeks, launchWeekStart } from "@/lib/launch-week";
import { getCurrentWeek } from "@/lib/showcase-service";
import { isMissingBuildWinnersTable, rankByVotes } from "@/lib/build-winner-service";
import { scoreService } from "@/lib/score-service";

export const dynamic = "force-dynamic";

const RECENT_WEEKS = 12;

type WinnerRow = { week: string; project_launch_id: string; user_id: string };

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const isWeek = (week: unknown): week is string => typeof week === "string" && !!launchWeekStart(week);
const missingTable = () =>
  bad("Falta aplicar la migración 20261226020000_build_of_the_week_winners.sql.", 503);

function findWinner(week: string) {
  return createServiceRoleClient()
    .from("build_of_the_week_winners")
    .select("week, project_launch_id, user_id")
    .eq("week", week)
    .maybeSingle<WinnerRow>();
}

// GET /api/admin/build-winner?week=YYYY-Wxx — lanzamientos de la semana por votos,
// el ganador actual y las últimas semanas. Sin week, la última semana cerrada.
export async function GET(request: NextRequest) {
  await requireAdmin();

  const currentWeek = getCurrentWeek();
  const week = new URL(request.url).searchParams.get("week") || addWeeks(currentWeek, -1);
  if (!isWeek(week)) return bad("week tiene que ser YYYY-Wxx.");

  try {
    const weeks = Array.from({ length: RECENT_WEEKS }, (_, i) => addWeeks(currentWeek, -i));
    const [{ launches }, { data, error }] = await Promise.all([
      getWeekLaunches(week),
      createServiceRoleClient()
        .from("build_of_the_week_winners")
        .select("week, project_launch_id, user_id")
        .in("week", Array.from(new Set([week, ...weeks]))),
    ]);
    if (error && !isMissingBuildWinnersTable(error)) throw error;

    const winners = new Map(((data || []) as WinnerRow[]).map((row) => [row.week, row]));
    const winner = winners.get(week);
    return NextResponse.json({
      week,
      currentWeek,
      launches: rankByVotes(launches),
      winner: winner ? { projectLaunchId: winner.project_launch_id, userId: winner.user_id } : null,
      recentWeeks: weeks.map((value) => ({ week: value, hasWinner: winners.has(value) })),
      winnersUnavailable: !!error,
    });
  } catch (error) {
    console.error("[build-winner] GET error:", error);
    return bad("No se pudieron cargar los lanzamientos.", 500);
  }
}

// POST /api/admin/build-winner { week, projectLaunchId } — elige o reemplaza al ganador.
export async function POST(request: NextRequest) {
  await requireAdmin();

  const body = await request.json().catch(() => null);
  const week = body?.week;
  const projectLaunchId = body?.projectLaunchId;
  if (!isWeek(week) || typeof projectLaunchId !== "string" || !projectLaunchId) {
    return bad("week y projectLaunchId son requeridos.");
  }
  if (compareWeeks(week, getCurrentWeek()) > 0) return bad("Esa semana todavía no empezó.");

  try {
    const db = createServiceRoleClient();
    const { data: launch, error: launchError } = await db
      .from("project_launches")
      .select("id, user_id, launch_week")
      .eq("id", projectLaunchId)
      .maybeSingle();
    if (launchError) throw launchError;
    if (!launch) return bad("No encontramos ese lanzamiento.", 404);
    if (launch.launch_week !== week) return bad(`Ese lanzamiento es de la semana ${launch.launch_week}.`);

    const { data: previous, error: previousError } = await findWinner(week);
    if (isMissingBuildWinnersTable(previousError)) return missingTable();
    if (previousError) throw previousError;

    const { error } = await db
      .from("build_of_the_week_winners")
      .upsert(
        { week, project_launch_id: launch.id, user_id: launch.user_id, decided_by: "admin" },
        { onConflict: "week" },
      );
    if (error) throw error;

    await scoreService.recomputeScore(launch.user_id);
    if (previous && previous.user_id !== launch.user_id) {
      await scoreService.recomputeScore(previous.user_id);
    }

    return NextResponse.json({ success: true, week, projectLaunchId: launch.id });
  } catch (error) {
    console.error("[build-winner] POST error:", error);
    return bad("No se pudo guardar el Build of the Week.", 500);
  }
}

// DELETE /api/admin/build-winner?week=YYYY-Wxx (o body { week }) — quita al ganador.
export async function DELETE(request: NextRequest) {
  await requireAdmin();

  const week =
    new URL(request.url).searchParams.get("week") ?? (await request.json().catch(() => null))?.week;
  if (!isWeek(week)) return bad("week requerida.");

  try {
    const { data: previous, error: previousError } = await findWinner(week);
    if (isMissingBuildWinnersTable(previousError)) return missingTable();
    if (previousError) throw previousError;
    if (!previous) return NextResponse.json({ success: true, week });

    const { error } = await createServiceRoleClient()
      .from("build_of_the_week_winners")
      .delete()
      .eq("week", week);
    if (error) throw error;

    await scoreService.recomputeScore(previous.user_id);
    return NextResponse.json({ success: true, week });
  } catch (error) {
    console.error("[build-winner] DELETE error:", error);
    return bad("No se pudo quitar el Build of the Week.", 500);
  }
}
