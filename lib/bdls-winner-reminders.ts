import React from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emailFailure, sendRenderedEmail, type EmailFailure } from "@/lib/email";
import { BdlsWinnerReminderEmail } from "@/components/emails/BdlsWinnerReminderEmail";
import {
  OPEN_STATUSES,
  bdlsDeadline,
  bdlsFormUrl,
  bdlsReviewUrl,
  followupPendingStep,
  isBdlsBuilderPending,
  type FollowupInterview,
} from "@/lib/bdls-autonomous";
import { sendOpsAlert } from "@/lib/ops-alert";

// Recordatorios del form. Días en UTC, con 0 = domingo: el ganador se elige el
// lunes, así que caen el miércoles y el jueves. El día habilita el envío; cuál
// toca sale del contador.
export const BDLS_WINNER_REMINDER_WEEKDAYS = [3, 4];
export const MAX_BDLS_WINNER_REMINDERS = 2;
// Recordatorios para aprobar la nota: uno a ~48 h y otro a ~24 h del vencimiento,
// cualquier día. El cron corre cada 24 horas, así que cada tramo mide 24 y le
// toca una sola corrida. El margen adelanta los tramos: con vencimiento a las
// 19:48, la corrida de las 19:00 dos días antes (faltan 48 h 48 min) es la de 48,
// y el segundo aviso no queda para la última hora.
export const BDLS_REVIEW_REMINDER_HOURS = [48, 24];
export const BDLS_REVIEW_REMINDER_MARGIN_HOURS = 3;
// Mínimo desde el último mail de BDLS que recibió el builder (invitación, nota
// lista o recordatorio). Menos de 24 porque Vercel no dispara a la hora exacta.
export const BDLS_WINNER_REMINDER_MIN_GAP_HOURS = 20;

const HOUR_MS = 60 * 60 * 1000;
const FLOW = "BDLS · recordatorio al ganador";
const REMINDER_COLS =
  "id, token, builder_name, builder_username, builder_email, status, invited_at, created_at, expires_at, form_submitted_at, builder_review_sent_at, builder_approved_at, winner_reminder_count, winner_reminder_sent_at, winner_reminder_error";

export type WinnerReminderInterview = FollowupInterview & {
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
  /** Vencimiento en hora de Argentina, para el texto. */
  deadline: string;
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
    2: "Tu nota de Builder de la Semana está por publicarse",
  },
};

export function isBdlsWinnerReminderDay(now: Date): boolean {
  return BDLS_WINNER_REMINDER_WEEKDAYS.includes(now.getUTCDay());
}

function formatDeadline(deadline: Date): string {
  const timeZone = "America/Argentina/Buenos_Aires";
  const day = deadline.toLocaleDateString("es-AR", { timeZone, weekday: "long", day: "numeric", month: "long" });
  const time = deadline.toLocaleTimeString("es-AR", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day.replace(",", "")} a las ${time}`;
}

function formReminder(row: WinnerReminderInterview, now: Date): 1 | 2 | null {
  if (!isBdlsWinnerReminderDay(now)) return null;
  if (row.winner_reminder_count >= MAX_BDLS_WINNER_REMINDERS) return null;
  // Si el anterior falló, el builder nunca lo recibió: va el texto del primero.
  return row.winner_reminder_count > 0 && !row.winner_reminder_error ? 2 : 1;
}

function reviewReminder(row: WinnerReminderInterview, deadline: Date, now: Date): 1 | 2 | null {
  const [first, second] = BDLS_REVIEW_REMINDER_HOURS.map(
    (hours) => deadline.getTime() - (hours + BDLS_REVIEW_REMINDER_MARGIN_HOURS) * HOUR_MS
  );
  if (now.getTime() < first) return null;
  const reminder = now.getTime() < second ? 1 : 2;

  // El contador es compartido con el form, así que acá no limita: sale uno por
  // tramo. Un envío anterior a form_submitted_at fue del form y no cuenta. Se
  // compara con esa fecha y no con builder_review_sent_at porque esa se renueva
  // con cada ronda de cambios y habilitaría un tercer mail.
  const lastSent = Date.parse(row.winner_reminder_sent_at || "");
  const sentInWindow =
    lastSent >= Date.parse(row.form_submitted_at || "") && lastSent >= (reminder === 1 ? first : second);
  return sentInWindow ? null : reminder;
}

/** El recordatorio que le toca hoy a este builder, o null si no hay que escribirle. */
export function nextWinnerReminder(
  row: WinnerReminderInterview,
  now: Date
): WinnerReminder | null {
  if (!isBdlsBuilderPending(row, now)) return null;
  const step = followupPendingStep(row);
  // Mientras generamos la nota la pelota está de nuestro lado.
  if (row.status === "generating" || (step === "review" && row.status !== "ready")) return null;

  const to = row.builder_email?.trim();
  if (!to) return null;
  const deadline = bdlsDeadline(row);
  if (!deadline || deadline <= now) return null;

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

  const reminder = step === "form" ? formReminder(row, now) : reviewReminder(row, deadline, now);
  if (!reminder) return null;
  return {
    to,
    step,
    reminder,
    subject: SUBJECTS[step][reminder],
    actionUrl: step === "form" ? bdlsFormUrl(row.token) : bdlsReviewUrl(row.token),
    deadline: formatDeadline(deadline),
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
  if (error) throw error;
  return data?.length === 1;
}

async function deliverReminder(
  row: WinnerReminderInterview,
  mail: WinnerReminder
): Promise<EmailFailure | null> {
  try {
    const result = await sendRenderedEmail({
      to: mail.to,
      subject: mail.subject,
      react: React.createElement(BdlsWinnerReminderEmail, {
        builderName: row.builder_name || row.builder_username,
        step: mail.step,
        reminder: mail.reminder,
        actionUrl: mail.actionUrl,
        deadline: mail.deadline,
      }),
    });
    return emailFailure(result);
  } catch (e: any) {
    return { message: e?.message || String(e), httpStatus: null };
  }
}

/** Manda los recordatorios del día. No tira: los errores vuelven en el resultado. */
export async function sendBdlsWinnerReminders(
  supabase: SupabaseClient,
  now: Date
): Promise<WinnerRemindersResult> {
  const result: WinnerRemindersResult = { sent: [], failed: [] };
  try {
    const { data, error } = await supabase
      .from("builder_interviews")
      .select(REMINDER_COLS)
      .in("status", OPEN_STATUSES);
    if (error) throw error;

    for (const row of (data || []) as WinnerReminderInterview[]) {
      const mail = nextWinnerReminder(row, now);
      if (!mail) continue;
      const username = row.builder_username;

      let failure: EmailFailure | null;
      try {
        if (!(await claimReminder(supabase, row, now))) continue;
        failure = await deliverReminder(row, mail);
      } catch (e: any) {
        await sendOpsAlert({ flow: FLOW, service: "supabase", error: e });
        result.failed.push({ username, error: e?.message || String(e) });
        continue;
      }

      if (!failure) {
        result.sent.push({ username, step: mail.step, reminder: mail.reminder });
        continue;
      }

      await sendOpsAlert({ flow: FLOW, service: "resend", httpStatus: failure.httpStatus, error: failure.message });
      result.failed.push({ username, error: failure.message });
      const { error: markErr } = await supabase
        .from("builder_interviews")
        .update({ winner_reminder_error: failure.message })
        .eq("id", row.id);
      if (markErr) {
        console.error("[bdls-winner-reminders] mark error:", row.id, markErr);
      }
    }
  } catch (e: any) {
    await sendOpsAlert({ flow: FLOW, service: "supabase", error: e });
    result.error = e?.message || String(e);
  }
  return result;
}
