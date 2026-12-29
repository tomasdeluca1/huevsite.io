import { NextRequest, NextResponse } from "next/server";
import { closeOverdueBdlsInterviews } from "@/lib/bdls-autonomous";
import { isBdlsWinnerReminderDay, sendBdlsWinnerReminders } from "@/lib/bdls-winner-reminders";
import { completeLastBuildWinner } from "@/lib/build-winner-service";
import { sanitizeError, sendOpsAlert } from "@/lib/ops-alert";
import { retryFailedDeliveries } from "@/lib/social-deliveries";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { withApiMonitoring } from "@/lib/observability/sentry-api";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Mantenimiento diario de los dos premios, 19:00 UTC = 16:00 ART:
// - miércoles y jueves, recordatorio al ganador (lib/bdls-winner-reminders.ts);
// - cierra las entrevistas sin plazo. Es el final normal si el builder no
//   contesta o no aprueba, y no le avisa a nadie;
// - completa el mail y las redes del último Build of the Week;
// - reintenta las publicaciones que fallaron.
// Ningún paso tira: si uno falla, avisa por NOTIFY_EMAIL y los otros corren igual.
export const GET = withApiMonitoring({ route: "/api/cron/bdls-followup-alert", method: "GET" }, async (request: NextRequest) => {
  const authHeader = request.headers.get("authorization");
  const { searchParams } = new URL(request.url);
  const secret = searchParams.get("secret");
  const isCron = process.env.CRON_SECRET && authHeader === `Bearer ${process.env.CRON_SECRET}`;
  const isAdminSecret = secret && secret === process.env.ADMIN_SECRET;
  if (!isCron && !isAdminSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServiceRoleClient();
  const now = new Date();

  const reminders = isBdlsWinnerReminderDay(now) ? await sendBdlsWinnerReminders(supabase, now) : null;
  const interviews = await closeOverdueBdlsInterviews(supabase, now);
  const buildWinner = await completeLastBuildWinner(now).catch(async (error) => {
    await sendOpsAlert({ flow: "BOTW · completar al ganador", service: "supabase", error });
    return { ok: false as const, error: sanitizeError(error) };
  });
  const social = await retryFailedDeliveries(supabase, now);

  return NextResponse.json({
    success: !reminders?.error && !interviews.error && buildWinner?.ok !== false && !social.error,
    reminders,
    closed: interviews.closed,
    buildWinner,
    retried: social.retried,
  });
});
