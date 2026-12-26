import React from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendRenderedEmail } from "@/lib/email";
import { BdlsWinnerReminderEmail } from "@/components/emails/BdlsWinnerReminderEmail";
import {
  BDLS_FOLLOWUP_WINDOW_DAYS,
  bdlsFormUrl,
  bdlsReviewUrl,
  followupPendingStep,
  isBdlsBuilderPending,
  type FollowupInterview,
} from "@/lib/bdls-autonomous";

// Días en UTC, con 0 = domingo. El ganador se elige el lunes, así que el primer
// recordatorio cae el miércoles y el segundo el jueves, un día antes de la
// alerta a Tomás. El día habilita el envío; cuál toca sale del contador.
export const BDLS_WINNER_REMINDER_WEEKDAYS = [3, 4];
export const BDLS_ADMIN_ALERT_WEEKDAY = 5;
export const MAX_BDLS_WINNER_REMINDERS = 2;
// Mínimo desde el último mail de BDLS que recibió el builder (invitación, nota
// lista o recordatorio). Menos de 24 porque Vercel no dispara a la hora exacta.
export const BDLS_WINNER_REMINDER_MIN_GAP_HOURS = 20;

const HOUR_MS = 60 * 60 * 1000;
const REMINDER_COLS =
  "id, token, builder_name, builder_username, builder_email, status, invited_at, created_at, expires_at, form_submitted_at, builder_review_sent_at, builder_approved_at, winner_reminder_count, winner_reminder_sent_at, winner_reminder_error";

export type WinnerReminderInterview = Omit<FollowupInterview, "admin_alerted_at"> & {
  id: string;
  token: string;
  builder_name: string | null;
  builder_username: string;
  builder_email: string | null;
  expires_at: string | null;
  winner_reminder_count: number;
  winner_reminder_sent_at: string | null;
  winner_reminder_error: string | null;
};

export type WinnerReminder = {
  to: string;
  step: "form" | "review";
  reminder: 1 | 2;
  subject: string;
  actionUrl: string;
};

export type WinnerRemindersResult = {
  sent: { username: string; step: "form" | "review"; reminder: 1 | 2 }[];
  failed: { username: string; error: string }[];
  error?: string;
};

const SUBJECTS = {
  form: {
    1: "Nos falta tu entrevista de Builder de la Semana",
    2: "Todavía estás a tiempo de contar tu historia",
  },
  review: {
    1: "Tu nota de Builder de la Semana espera tu OK",
    2: "Falta solo tu OK para publicar tu nota",
  },
};

export function isBdlsWinnerReminderDay(now: Date): boolean {
  return BDLS_WINNER_REMINDER_WEEKDAYS.includes(now.getUTCDay());
}

export function isBdlsAdminAlertDay(now: Date): boolean {
  return now.getUTCDay() === BDLS_ADMIN_ALERT_WEEKDAY;
}

/** El recordatorio que le toca hoy a este builder, o null si no hay que escribirle. */
export function nextWinnerReminder(
  row: WinnerReminderInterview,
  now: Date
): WinnerReminder | null {
  if (!isBdlsWinnerReminderDay(now)) return null;
  if (!isBdlsBuilderPending(row, now)) return null;
  // Mientras regeneramos la nota la pelota está de nuestro lado.
  if (row.status === "generating") return null;

  const to = row.builder_email?.trim();
  if (!to) return null;
  if (!row.expires_at || !(new Date(row.expires_at) > now)) return null;

  if (row.winner_reminder_count >= MAX_BDLS_WINNER_REMINDERS) return null;
  const lastMailAt = Math.max(
    ...[
      row.invited_at || row.created_at,
      row.builder_review_sent_at,
      row.winner_reminder_sent_at,
    ].map((stamp) => (stamp ? new Date(stamp).getTime() : 0))
  );
  if (now.getTime() - lastMailAt < BDLS_WINNER_REMINDER_MIN_GAP_HOURS * HOUR_MS) {
    return null;
  }

  const step = followupPendingStep(row);
  // Si el anterior falló, el builder nunca lo recibió: va el texto del primero.
  const reminder =
    row.winner_reminder_count > 0 && !row.winner_reminder_error ? 2 : 1;
  return {
    to,
    step,
    reminder,
    subject: SUBJECTS[step][reminder],
    actionUrl: step === "form" ? bdlsFormUrl(row.token) : bdlsReviewUrl(row.token),
  };
}

// Reclama el envío antes de mandar: si otra corrida ya subió el contador, el
// update no toca ninguna fila. Preferimos perder un mail antes que duplicarlo.
async function claimReminder(
  supabase: SupabaseClient,
  row: WinnerReminderInterview,
  now: Date
): Promise<boolean> {
  const { data, error } = await supabase
    .from("builder_interviews")
    .update({
      winner_reminder_count: row.winner_reminder_count + 1,
      winner_reminder_sent_at: now.toISOString(),
      winner_reminder_error: null,
    })
    .eq("id", row.id)
    .eq("winner_reminder_count", row.winner_reminder_count)
    .select("id");
  if (error) throw new Error(`No se pudo reclamar el envío: ${error.message}`);
  return data?.length === 1;
}

async function deliverReminder(
  row: WinnerReminderInterview,
  mail: WinnerReminder
): Promise<string | null> {
  try {
    const result = await sendRenderedEmail({
      to: mail.to,
      subject: mail.subject,
      react: React.createElement(BdlsWinnerReminderEmail, {
        builderName: row.builder_name || row.builder_username,
        step: mail.step,
        reminder: mail.reminder,
        actionUrl: mail.actionUrl,
      }),
    });
    if (!result) return "RESEND_API_KEY is not configured";
    return result.error ? result.error.message || "Resend send failed" : null;
  } catch (e: any) {
    return e?.message || String(e);
  }
}

/** Manda los recordatorios del día. No tira: los errores vuelven en el resultado. */
export async function sendBdlsWinnerReminders(
  supabase: SupabaseClient,
  now: Date
): Promise<WinnerRemindersResult> {
  const result: WinnerRemindersResult = { sent: [], failed: [] };
  try {
    const since = new Date(
      now.getTime() - BDLS_FOLLOWUP_WINDOW_DAYS * 24 * HOUR_MS
    ).toISOString();
    const { data, error } = await supabase
      .from("builder_interviews")
      .select(REMINDER_COLS)
      .gte("invited_at", since);
    if (error) throw new Error(error.message);

    for (const row of (data || []) as WinnerReminderInterview[]) {
      const mail = nextWinnerReminder(row, now);
      if (!mail) continue;
      const username = row.builder_username;

      let failure: string | null;
      try {
        if (!(await claimReminder(supabase, row, now))) continue;
        failure = await deliverReminder(row, mail);
      } catch (e: any) {
        console.error("[bdls-winner-reminders] claim error:", row.id, e);
        result.failed.push({ username, error: e?.message || String(e) });
        continue;
      }

      if (!failure) {
        result.sent.push({ username, step: mail.step, reminder: mail.reminder });
        continue;
      }

      console.error("[bdls-winner-reminders] email error:", row.id, failure);
      result.failed.push({ username, error: failure });
      const { error: markErr } = await supabase
        .from("builder_interviews")
        .update({ winner_reminder_error: failure })
        .eq("id", row.id);
      if (markErr) {
        console.error("[bdls-winner-reminders] mark error:", row.id, markErr);
      }
    }
  } catch (e: any) {
    console.error("[bdls-winner-reminders] error:", e);
    result.error = e?.message || String(e);
  }
  return result;
}
