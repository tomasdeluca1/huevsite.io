import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { sendRenderedEmail } from "@/lib/email";
import { BdlsFollowupAlertEmail } from "@/components/emails/BdlsFollowupAlertEmail";
import {
  bdlsSiteUrl,
  followupPendingStep,
  isBdlsFollowupCandidate,
  type FollowupInterview,
} from "@/lib/bdls-autonomous";
import {
  isBdlsAdminAlertDay,
  isBdlsWinnerReminderDay,
  sendBdlsWinnerReminders,
} from "@/lib/bdls-winner-reminders";
import React from "react";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type InterviewRow = FollowupInterview & {
  id: string;
  builder_name: string | null;
  builder_username: string;
};

// Corre todos los días a las 19:00 UTC = 16:00 ART y decide por día UTC.
// Miércoles y jueves: recordatorio al ganador (lib/bdls-winner-reminders.ts).
// Viernes: avisa a Tomás solo si el builder no completó el form o no aprobó
// la nota. admin_alerted_at lo hace idempotente.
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

  // Consulta aparte y sin throw: si falla, la alerta del viernes sale igual.
  const reminders = isBdlsWinnerReminderDay(now)
    ? await sendBdlsWinnerReminders(supabase, now)
    : null;

  if (!isBdlsAdminAlertDay(now)) {
    return NextResponse.json({ success: !reminders?.error, alerted: 0, reminders });
  }

  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from("builder_interviews")
    .select(
      "id, builder_name, builder_username, status, invited_at, created_at, form_submitted_at, builder_review_sent_at, builder_approved_at, admin_alerted_at"
    )
    .gte("invited_at", weekAgo)
    .is("admin_alerted_at", null);

  if (error) {
    console.error("[bdls-followup-alert] query error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const pending = ((data || []) as InterviewRow[]).filter((row) =>
    isBdlsFollowupCandidate(row, now)
  );

  if (pending.length === 0) {
    return NextResponse.json({ success: true, alerted: 0 });
  }

  const siteUrl = bdlsSiteUrl();
  const items = pending.map((row) => ({
    builderName: row.builder_name || row.builder_username,
    builderUsername: row.builder_username,
    step: followupPendingStep(row),
    adminUrl: `${siteUrl}/admin/interviews/${row.id}`,
    profileUrl: `${siteUrl}/${row.builder_username}`,
  }));

  const notifyTo = process.env.NOTIFY_EMAIL || "";
  if (!notifyTo) {
    return NextResponse.json(
      { error: "NOTIFY_EMAIL is not configured", pending: pending.length },
      { status: 500 }
    );
  }

  try {
    await sendRenderedEmail({
      to: notifyTo,
      subject:
        pending.length === 1
          ? `BDLS: ${items[0].builderName} todavía no respondió`
          : `BDLS: ${pending.length} builders todavía no respondieron`,
      react: React.createElement(BdlsFollowupAlertEmail, { items }),
    });
  } catch (e: any) {
    console.error("[bdls-followup-alert] email error:", e);
    return NextResponse.json(
      { error: e?.message || "No se pudo enviar el aviso." },
      { status: 500 }
    );
  }

  const ids = pending.map((row) => row.id);
  const alertedAt = now.toISOString();
  const { error: markErr } = await supabase
    .from("builder_interviews")
    .update({ admin_alerted_at: alertedAt })
    .in("id", ids);

  if (markErr) {
    console.error("[bdls-followup-alert] mark error:", markErr);
    return NextResponse.json({ error: markErr.message }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    alerted: pending.length,
    builders: items.map((item) => ({
      username: item.builderUsername,
      step: item.step,
    })),
  });
}
