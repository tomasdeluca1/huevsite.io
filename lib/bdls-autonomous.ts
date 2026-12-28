import React from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emailFailure, sendRenderedEmail } from "@/lib/email";
import { BuilderReviewReadyEmail } from "@/components/emails/BuilderReviewReadyEmail";
import { sendOpsAlert } from "@/lib/ops-alert";
import { isMissingColumn } from "@/lib/supabase/errors";

export const MAX_BDLS_AUTO_REVISIONS = 2;
export const BDLS_FOLLOWUP_WINDOW_DAYS = 7;

// La entrevista es opcional y se cierra sola el viernes a las 19:00 UTC (16:00
// ART), con al menos 3 días desde la invitación. Si el builder contestó o
// recibió la nota sobre la hora, tiene 48 horas más para revisarla.
export const BDLS_CLOSE_WEEKDAY = 5;
export const BDLS_CLOSE_HOUR_UTC = 19;
export const BDLS_MIN_RESPONSE_DAYS = 3;
export const BDLS_REVIEW_GRACE_HOURS = 48;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
// Las más viejas que esto quedan como están: su link ya venció.
const CLOSE_LOOKBACK_DAYS = 30;
const OPEN_STATUSES = ["invited", "submitted", "generating", "ready"];

export type ApprovePublishInput = {
  status: string;
  formSubmittedAt: string | null;
  blogPostId: string | null;
  nowIso: string;
};

export type ApprovePublishResult =
  | {
      ok: true;
      interview: { builder_approved_at: string; status: "published" };
      blog: { is_published: true; published_at: string };
    }
  | { ok: false; error: string };

export function buildApprovePublishUpdates(
  input: ApprovePublishInput
): ApprovePublishResult {
  // Sin form enviado no hay entrevista: nada generado a partir del perfil se publica.
  if (!input.formSubmittedAt) {
    return { ok: false, error: "El builder no completó la entrevista." };
  }
  if (input.status !== "ready") {
    return {
      ok: false,
      error: `No se puede publicar en status "${input.status}".`,
    };
  }
  if (!input.blogPostId) {
    return { ok: false, error: "No hay blog post asociado." };
  }
  return {
    ok: true,
    interview: {
      builder_approved_at: input.nowIso,
      status: "published",
    },
    blog: {
      is_published: true,
      published_at: input.nowIso,
    },
  };
}

export function canAutoRegenerate(revisionCount: number): boolean {
  return revisionCount < MAX_BDLS_AUTO_REVISIONS;
}

export function nextRevisionCount(revisionCount: number): number {
  return revisionCount + 1;
}

export type FollowupInterview = {
  status: string;
  invited_at?: string | null;
  created_at?: string | null;
  form_submitted_at: string | null;
  builder_review_sent_at: string | null;
  builder_approved_at: string | null;
};

export function followupPendingStep(
  row: Pick<FollowupInterview, "form_submitted_at">
): "form" | "review" {
  return row.form_submitted_at ? "review" : "form";
}

// Pendiente del lado del builder: falta el form, o le mandamos la nota y no la
// aprobó. Lo usan los recordatorios al ganador.
export function isBdlsBuilderPending(
  row: FollowupInterview,
  now: Date = new Date(),
  windowDays = BDLS_FOLLOWUP_WINDOW_DAYS
): boolean {
  if (row.status === "published" || row.status === "expired") return false;

  const stamp = row.invited_at || row.created_at;
  if (!stamp) return false;
  const ageMs = now.getTime() - new Date(stamp).getTime();
  if (Number.isNaN(ageMs) || ageMs > windowDays * DAY_MS) return false;

  if (!row.form_submitted_at) return true;
  return Boolean(row.builder_review_sent_at && !row.builder_approved_at);
}

/** Cuándo se cierra sola esta entrevista. null si no tiene fecha de invitación. */
export function bdlsDeadline(row: FollowupInterview): Date | null {
  const invited = Date.parse(row.invited_at || row.created_at || "");
  if (Number.isNaN(invited)) return null;

  const friday = new Date(invited + BDLS_MIN_RESPONSE_DAYS * DAY_MS);
  friday.setUTCDate(friday.getUTCDate() + ((BDLS_CLOSE_WEEKDAY - friday.getUTCDay() + 7) % 7));
  friday.setUTCHours(BDLS_CLOSE_HOUR_UTC, 0, 0, 0);
  if (friday.getTime() < invited + BDLS_MIN_RESPONSE_DAYS * DAY_MS) {
    friday.setUTCDate(friday.getUTCDate() + 7);
  }

  const grace = [row.form_submitted_at, row.builder_review_sent_at].map((stamp) =>
    stamp ? Date.parse(stamp) + BDLS_REVIEW_GRACE_HOURS * HOUR_MS : 0
  );
  return new Date(Math.max(friday.getTime(), ...grace));
}

export type BdlsCloseReason = "no_form" | "not_approved" | "revision_limit";

/** Por qué hay que cerrarla ahora, o null si sigue abierta o ya terminó. */
export function bdlsCloseReason(row: FollowupInterview, now: Date): BdlsCloseReason | null {
  if (!OPEN_STATUSES.includes(row.status) || row.builder_approved_at) return null;
  const deadline = bdlsDeadline(row);
  if (!deadline || now < deadline) return null;
  return row.form_submitted_at ? "not_approved" : "no_form";
}

/**
 * Cierra una entrevista sin publicarla. Devuelve false si ya estaba cerrada o
 * publicada, así que repetirlo no hace nada. Tira si falla la base.
 */
export async function closeBdlsInterview(
  db: SupabaseClient,
  id: string,
  reason: BdlsCloseReason,
  now: Date
): Promise<boolean> {
  const close = (patch: Record<string, string>) =>
    db.from("builder_interviews").update(patch).eq("id", id).in("status", OPEN_STATUSES).select("id");

  let { data, error } = await close({ status: "expired", closed_at: now.toISOString(), closed_reason: reason });
  // Antes de la migración alcanza con el estado.
  if (isMissingColumn(error)) ({ data, error } = await close({ status: "expired" }));
  if (error) throw error;
  return data?.length === 1;
}

export type CloseOverdueResult = {
  closed: { username: string; reason: BdlsCloseReason }[];
  error?: string;
};

/**
 * Cierra las entrevistas que se quedaron sin plazo. Es el final normal de un
 * ciclo sin respuesta y no le avisa a nadie; solo alerta si falla la base.
 */
export async function closeOverdueBdlsInterviews(db: SupabaseClient, now: Date): Promise<CloseOverdueResult> {
  const closed: CloseOverdueResult["closed"] = [];
  try {
    const { data, error } = await db
      .from("builder_interviews")
      .select(
        "id, builder_username, status, invited_at, created_at, form_submitted_at, builder_review_sent_at, builder_approved_at"
      )
      .in("status", OPEN_STATUSES)
      .gte("invited_at", new Date(now.getTime() - CLOSE_LOOKBACK_DAYS * DAY_MS).toISOString());
    if (error) throw error;
    for (const row of (data || []) as (FollowupInterview & { id: string; builder_username: string })[]) {
      const reason = bdlsCloseReason(row, now);
      if (reason && (await closeBdlsInterview(db, row.id, reason, now))) {
        closed.push({ username: row.builder_username, reason });
      }
    }
    return { closed };
  } catch (error) {
    await sendOpsAlert({ flow: "BDLS · cierre automático", service: "supabase", error });
    return { closed, error: "close_failed" };
  }
}

export function bdlsSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL || "https://huevsite.io";
}

export function bdlsFormUrl(token: string): string {
  return `${bdlsSiteUrl()}/builder-de-la-semana/${token}`;
}

export function bdlsReviewUrl(token: string): string {
  return `${bdlsSiteUrl()}/builder-de-la-semana/review/${token}`;
}

export function bdlsBlogUrl(slug: string): string {
  return `${bdlsSiteUrl()}/blog/${slug}`;
}

export async function sendBuilderReviewReadyEmail(opts: {
  to: string | null | undefined;
  builderName: string;
  token: string;
}): Promise<boolean> {
  if (!opts.to) return false;
  const reviewUrl = bdlsReviewUrl(opts.token);
  const failure = emailFailure(
    await sendRenderedEmail({
      to: opts.to,
      subject: "Tu nota de Builder de la Semana ya está para revisar",
      react: React.createElement(BuilderReviewReadyEmail, {
        builderName: opts.builderName,
        reviewUrl,
      }),
    })
  );
  if (!failure) return true;
  await sendOpsAlert({
    flow: "BDLS · mail de nota lista",
    service: "resend",
    httpStatus: failure.httpStatus,
    error: failure.message,
  });
  return false;
}
