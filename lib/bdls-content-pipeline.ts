import React from "react";
import crypto from "crypto";
import { Resend } from "resend";
import { render } from "@react-email/render";
import { WinnerEmail } from "@/components/emails/WinnerEmail";
import { bdlsCycleEnd } from "@/lib/bdls-autonomous";
import { emailFrom, emailReplyTo } from "@/lib/email-from";
import { sendOpsAlert } from "@/lib/ops-alert";

// Lo que pasa cuando alguien gana Builder de la Semana. Lo comparten:
//   - /api/admin/pick-winner (cron del lunes, 03:00 UTC)
//   - /api/admin/auto-bdls-from-profile (a mano)
//   - /api/admin/showcase-winner (ganador manual desde /admin)
//
// Guarda al ganador, crea la invitación a la entrevista y manda WinnerEmail.
// Acá NO se genera ninguna nota: sin las respuestas del builder habría que
// inventarle citas. La nota se genera recién cuando envía el form
// (app/api/builder-interview/[token]) y se publica cuando él la aprueba o al
// vencer la entrevista (lib/bdls-autonomous.ts).

const ACTIVE_INTERVIEW_STATUSES = ["invited", "submitted", "generating", "ready"];
const WINNER_MAIL_FLOW = "BDLS · mail al ganador";

function getResend() {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY not configured");
  return new Resend(key);
}

function resendFailureMessage(error: unknown): string {
  if (!error) return "Resend send failed";
  if (typeof error === "string") return error;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return String(error);
}

export type WinnerProfile = {
  id: string;
  username: string;
  name: string | null;
};

export type ProcessResult = {
  username: string;
  interviewId: string | null;
  /** Link al form de la entrevista, que es opcional. */
  formUrl: string | null;
  emailSent: boolean;
  emailError?: string | null;
};

async function ensureWinnerRow(supabase: any, userId: string, week: string) {
  const { data: existing } = await supabase
    .from("showcase_winners")
    .select("id")
    .eq("user_id", userId)
    .eq("week", week)
    .maybeSingle();
  if (existing) return false;
  const { error } = await supabase.from("showcase_winners").insert({ user_id: userId, week });
  if (error) throw new Error(`No pude insertar el winner: ${error.message}`);
  return true;
}

async function sendWinnerEmail(
  supabase: any,
  profile: WinnerProfile,
  week: string,
  formUrl?: string
): Promise<{ sent: boolean; error?: string | null }> {
  try {
    const { data: authUser } = await supabase.auth.admin.getUserById(profile.id);
    const builderEmail = authUser?.user?.email;
    if (!builderEmail) return { sent: false, error: "No email on auth.users" };
    const html = await render(
      React.createElement(WinnerEmail, {
        name: profile.name || profile.username,
        username: profile.username,
        week,
        formUrl,
      })
    );
    const sendResult = await getResend().emails.send({
      from: emailFrom(),
      replyTo: emailReplyTo(),
      to: builderEmail,
      subject: "🏆 ¡Sos el builder de la semana en Huevsite!",
      html,
    });
    if (sendResult.error) {
      const message = resendFailureMessage(sendResult.error);
      await sendOpsAlert({
        flow: WINNER_MAIL_FLOW,
        service: "resend",
        httpStatus: sendResult.error.statusCode,
        error: message,
      });
      return { sent: false, error: message };
    }
    return { sent: true, error: null };
  } catch (e: any) {
    await sendOpsAlert({ flow: WINNER_MAIL_FLOW, service: "resend", error: e });
    return { sent: false, error: e?.message || String(e) };
  }
}

function interviewFormUrl(token: string): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://huevsite.io";
  return `${siteUrl}/builder-de-la-semana/${token}`;
}

async function findActiveInterview(
  supabase: any,
  username: string
): Promise<{ id: string; token: string } | null> {
  const { data } = await supabase
    .from("builder_interviews")
    .select("id, token, status, expires_at, invited_at, created_at, form_submitted_at, builder_review_sent_at, builder_approved_at")
    .eq("builder_username", username)
    .in("status", ACTIVE_INTERVIEW_STATUSES)
    .order("invited_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data?.token) return null;
  const now = new Date();
  if (data.expires_at && new Date(data.expires_at) < now) return null;
  // Es de un ciclo anterior que quedó abierto: este premio lleva invitación nueva.
  const cycleEnd = bdlsCycleEnd(data);
  if (cycleEnd && cycleEnd < now) return null;
  return { id: data.id, token: data.token };
}

async function ensureInterviewInvitation(
  supabase: any,
  profile: WinnerProfile
): Promise<{ interviewId: string | null; formUrl: string | null }> {
  const existing = await findActiveInterview(supabase, profile.username);
  if (existing) {
    return { interviewId: existing.id, formUrl: interviewFormUrl(existing.token) };
  }

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: authUser } = await supabase.auth.admin.getUserById(profile.id);

  const { data: insertedInterview, error: interviewErr } = await supabase
    .from("builder_interviews")
    .insert({
      token,
      builder_username: profile.username,
      builder_email: authUser?.user?.email || null,
      builder_name: profile.name || profile.username,
      expires_at: expiresAt,
      status: "invited",
    })
    .select("id")
    .single();

  if (interviewErr || !insertedInterview) {
    await sendOpsAlert({ flow: "BDLS · invitación a la entrevista", service: "supabase", error: interviewErr });
    return { interviewId: null, formUrl: null };
  }

  return { interviewId: insertedInterview.id, formUrl: interviewFormUrl(token) };
}

export async function processWinnerForWeek(
  supabase: any,
  opts: { profile: WinnerProfile; week: string; sendEmail?: boolean }
): Promise<ProcessResult> {
  const { profile, week, sendEmail = true } = opts;

  await ensureWinnerRow(supabase, profile.id, week);
  const { interviewId, formUrl } = await ensureInterviewInvitation(supabase, profile);
  const mail = sendEmail
    ? await sendWinnerEmail(supabase, profile, week, formUrl || undefined)
    : { sent: false, error: null };

  return {
    username: profile.username,
    interviewId,
    formUrl,
    emailSent: mail.sent,
    emailError: mail.error ?? null,
  };
}

export async function processManualShowcaseWinner(
  supabase: any,
  opts: { userId: string; week: string }
): Promise<ProcessResult> {
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, username, name")
    .eq("id", opts.userId)
    .maybeSingle();

  if (error || !profile) {
    throw new Error(error?.message || `Perfil ${opts.userId} no encontrado`);
  }

  return processWinnerForWeek(supabase, { profile, week: opts.week });
}
