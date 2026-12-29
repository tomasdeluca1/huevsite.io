import { NextRequest, NextResponse } from "next/server";
import { closeBuildWeek, lastClosedWeek } from "@/lib/build-winner-service";
import { compareWeeks, currentLaunchWeek, launchWeekStart } from "@/lib/launch-week";
import { sanitizeError, sendOpsAlert } from "@/lib/ops-alert";
import { withApiMonitoring } from "@/lib/observability/sentry-api";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Lunes 03:05 UTC = 00:05 ART. Cierra la semana anterior de Builders Hunt.
// ?week=YYYY-Wxx vuelve a correr una semana ya cerrada; es seguro repetirlo.
export const GET = withApiMonitoring({ route: "/api/cron/pick-build-winner", method: "GET" }, async (request: NextRequest) => {
  const authHeader = request.headers.get("authorization");
  const { searchParams } = new URL(request.url);
  const secret = searchParams.get("secret");
  const isCron = process.env.CRON_SECRET && authHeader === `Bearer ${process.env.CRON_SECRET}`;
  const isAdminSecret = secret && secret === process.env.ADMIN_SECRET;
  if (!isCron && !isAdminSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const week = searchParams.get("week") || lastClosedWeek();
  if (!launchWeekStart(week)) {
    return NextResponse.json({ error: "week tiene que ser YYYY-Wxx." }, { status: 400 });
  }
  if (compareWeeks(week, currentLaunchWeek()) >= 0) {
    return NextResponse.json({ error: `La semana ${week} todavía no cerró.` }, { status: 400 });
  }

  try {
    return NextResponse.json(await closeBuildWeek(week));
  } catch (error) {
    await sendOpsAlert({ flow: "BOTW · elección del ganador", service: "supabase", error });
    return NextResponse.json({ ok: false, week, error: sanitizeError(error) }, { status: 500 });
  }
});
