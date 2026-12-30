import { NextRequest, NextResponse } from "next/server";
import { closeOverdueBdlsInterviews } from "@/lib/bdls-autonomous";
import { sendBdlsWinnerReminders } from "@/lib/bdls-winner-reminders";
import { completeLastBuildWinner } from "@/lib/build-winner-service";
import { sanitizeError, sendOpsAlert } from "@/lib/ops-alert";
import { retryFailedDeliveries } from "@/lib/social-deliveries";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Mantenimiento diario de los dos premios, 19:00 UTC = 16:00 ART:
// - recordatorios al ganador (lib/bdls-winner-reminders.ts): el form, miércoles
//   y jueves; la nota sin aprobar, a ~48 h y ~24 h del vencimiento;
// - termina las entrevistas vencidas: publica la nota si el builder mandó el
//   form y no la aprobó, y cierra sin publicar las que no tienen form;
// - completa el mail y las redes del último Build of the Week;
// - reintenta las publicaciones que fallaron.
// Ningún paso tira: si uno falla, avisa por NOTIFY_EMAIL y los otros corren igual.
export async function GET(request: NextRequest) {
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

  const reminders = await sendBdlsWinnerReminders(supabase, now);
  const interviews = await closeOverdueBdlsInterviews(supabase, now);
  const buildWinner = await completeLastBuildWinner(now).catch(async (error) => {
    await sendOpsAlert({ flow: "BOTW · completar al ganador", service: "supabase", error });
    return { ok: false as const, error: sanitizeError(error) };
  });
  const social = await retryFailedDeliveries(supabase, now);

  return NextResponse.json({
    success: !reminders.error && !interviews.error && buildWinner?.ok !== false && !social.error,
    reminders,
    closed: interviews.closed,
    published: interviews.published,
    notReady: interviews.notReady,
    buildWinner,
    retried: social.retried,
  });
}
