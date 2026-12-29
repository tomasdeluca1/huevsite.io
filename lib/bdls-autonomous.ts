import React from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { announceInterview } from "@/lib/bdls-announcement";
import { emailFailure, sendRenderedEmail } from "@/lib/email";
import { BuilderReviewReadyEmail } from "@/components/emails/BuilderReviewReadyEmail";
import { sendOpsAlert } from "@/lib/ops-alert";
import { isMissingColumn, type DbError } from "@/lib/supabase/errors";

export const MAX_BDLS_AUTO_REVISIONS = 2;
export const BDLS_FOLLOWUP_WINDOW_DAYS = 7;

// La entrevista es opcional y vence en expires_at, nunca antes. Al vencer, si el
// builder mandó el form la nota se publica sola; si no, se cierra sin publicar.
//
// El ciclo del premio termina el viernes a las 19:00 UTC (16:00 ART), con al
// menos 3 días desde la invitación y 48 horas más si el builder contestó o
// recibió la nota sobre la hora. Es el vencimiento solo si falta expires_at.
export const BDLS_CLOSE_WEEKDAY = 5;
export const BDLS_CLOSE_HOUR_UTC = 19;
export const BDLS_MIN_RESPONSE_DAYS = 3;
export const BDLS_REVIEW_GRACE_HOURS = 48;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
// Se cuenta desde el vencimiento. Deja una semana de reintentos y evita publicar
// de golpe notas que quedaron abiertas hace meses.
const CLOSE_LOOKBACK_DAYS = 7;
export const OPEN_STATUSES = ["invited", "submitted", "generating", "ready"];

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
  expires_at?: string | null;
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
// aprobó. La ventana es solo para el form: la nota se puede aprobar hasta que
// vence. Lo usan los recordatorios al ganador.
export function isBdlsBuilderPending(
  row: FollowupInterview,
  now: Date = new Date(),
  windowDays = BDLS_FOLLOWUP_WINDOW_DAYS
): boolean {
  if (row.status === "published" || row.status === "expired") return false;
  if (row.form_submitted_at) return Boolean(row.builder_review_sent_at && !row.builder_approved_at);

  const stamp = row.invited_at || row.created_at;
  if (!stamp) return false;
  const ageMs = now.getTime() - new Date(stamp).getTime();
  return !Number.isNaN(ageMs) && ageMs <= windowDays * DAY_MS;
}

/** Cuándo termina el ciclo del premio. null si no tiene fecha de invitación. */
export function bdlsCycleEnd(row: FollowupInterview): Date | null {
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

/** Cuándo vence la entrevista: expires_at o, si no tiene, el fin del ciclo. */
export function bdlsDeadline(row: FollowupInterview): Date | null {
  const expires = Date.parse(row.expires_at || "");
  return Number.isNaN(expires) ? bdlsCycleEnd(row) : new Date(expires);
}

export function isBdlsPastDeadline(row: FollowupInterview, now: Date): boolean {
  const deadline = bdlsDeadline(row);
  return deadline !== null && now >= deadline;
}

export type BdlsCloseReason = "no_form" | "auto_published_no_response" | "revision_limit";

/** Cómo termina si venció, o null si sigue abierta o ya terminó. */
export function bdlsCloseReason(
  row: FollowupInterview,
  now: Date
): Exclude<BdlsCloseReason, "revision_limit"> | null {
  if (!OPEN_STATUSES.includes(row.status) || row.builder_approved_at) return null;
  if (!isBdlsPastDeadline(row, now)) return null;
  return row.form_submitted_at ? "auto_published_no_response" : "no_form";
}

type ClosePatch = { status: string; closed_at?: string | null; closed_reason?: BdlsCloseReason | null };

// Antes de la migración de closed_at y closed_reason alcanza con el estado.
async function updateClosing<T extends { error: DbError }>(
  update: (patch: ClosePatch) => PromiseLike<T>,
  patch: ClosePatch
): Promise<T> {
  const result = await update(patch);
  return isMissingColumn(result.error) ? update({ status: patch.status }) : result;
}

/**
 * Cierra una entrevista sin publicarla. Devuelve false si ya estaba cerrada o
 * publicada, así que repetirlo no hace nada. Tira si falla la base.
 */
export async function closeBdlsInterview(
  db: SupabaseClient,
  id: string,
  reason: Exclude<BdlsCloseReason, "auto_published_no_response">,
  now: Date
): Promise<boolean> {
  const { data, error } = await updateClosing(
    (patch) => {
      const update = db.from("builder_interviews").update(patch).eq("id", id).in("status", OPEN_STATUSES);
      // Si el form entró recién, ya no es un cierre sin respuesta.
      return (reason === "no_form" ? update.is("form_submitted_at", null) : update).select("id");
    },
    { status: "expired", closed_at: now.toISOString(), closed_reason: reason }
  );
  if (error) throw error;
  return data?.length === 1;
}

/**
 * Publica una nota vencida que el builder no aprobó y la anuncia igual que una
 * aprobada. Devuelve false si cambió de estado en el medio (la aprobó, pidió
 * cambios u otra corrida la publicó). Tira si falla la base, sin dejarla publicada.
 */
async function autoPublishBdlsInterview(
  db: SupabaseClient,
  id: string,
  blog: { is_published: true; published_at: string }
): Promise<boolean> {
  const { data, error } = await updateClosing(
    (patch) =>
      db
        .from("builder_interviews")
        .update(patch)
        .eq("id", id)
        .eq("status", "ready")
        .is("builder_approved_at", null)
        .select(
          "id, builder_username, builder_name, blog_post_id, generated_twitter_post, generated_linkedin_post, generated_instagram_caption"
        ),
    { status: "published", closed_at: blog.published_at, closed_reason: "auto_published_no_response" }
  );
  if (error) throw error;
  const interview = data?.[0];
  if (!interview) return false;

  const { data: posts, error: blogError } = await db
    .from("blog_posts")
    .update(blog)
    .eq("id", interview.blog_post_id)
    .select("slug");
  if (blogError || !posts?.length) {
    const { error: revertError } = await updateClosing(
      (patch) => db.from("builder_interviews").update(patch).eq("id", id).eq("status", "published"),
      { status: "ready", closed_at: null, closed_reason: null }
    );
    if (revertError) console.error("[bdls-autonomous] revert error:", id, revertError);
    throw blogError || new Error(`No existe el blog post de la entrevista ${id}.`);
  }

  await announceInterview(db, interview, bdlsBlogUrl(posts[0].slug));
  return true;
}

export type CloseOverdueResult = {
  /** Vencidas sin form: se cerraron sin publicar. */
  closed: { username: string; reason: BdlsCloseReason }[];
  /** Vencidas con form y sin aprobar: la nota salió sola. */
  published: string[];
  /** Vencidas con form pero sin una nota lista: siguen abiertas para la próxima corrida. */
  notReady: string[];
  error?: string;
};

/**
 * Termina las entrevistas vencidas: publica la nota si el builder mandó el form
 * y cierra las que no. Son finales normales y no le avisan a nadie; alerta si
 * falla la base o si la nota que había que publicar no está lista.
 */
export async function closeOverdueBdlsInterviews(db: SupabaseClient, now: Date): Promise<CloseOverdueResult> {
  const result: CloseOverdueResult = { closed: [], published: [], notReady: [] };
  const fail = async (error: unknown) => {
    result.error = "close_failed";
    await sendOpsAlert({ flow: "BDLS · cierre automático", service: "supabase", error });
  };

  const { data, error } = await db
    .from("builder_interviews")
    .select(
      "id, builder_username, status, invited_at, created_at, expires_at, form_submitted_at, builder_review_sent_at, builder_approved_at, blog_post_id"
    )
    .in("status", OPEN_STATUSES);
  if (error) {
    await fail(error);
    return result;
  }

  const oldest = new Date(now.getTime() - CLOSE_LOOKBACK_DAYS * DAY_MS);
  type Row = FollowupInterview & { id: string; builder_username: string; blog_post_id: string | null };
  for (const row of (data || []) as Row[]) {
    const reason = bdlsCloseReason(row, now);
    if (!reason || isBdlsPastDeadline(row, oldest)) continue;
    const username = row.builder_username;
    try {
      if (reason === "no_form") {
        if (await closeBdlsInterview(db, row.id, reason, now)) result.closed.push({ username, reason });
        continue;
      }
      const plan = buildApprovePublishUpdates({
        status: row.status,
        formSubmittedAt: row.form_submitted_at,
        blogPostId: row.blog_post_id,
        nowIso: now.toISOString(),
      });
      if (!plan.ok) {
        result.notReady.push(username);
        await sendOpsAlert({
          flow: "BDLS · publicación automática",
          service: "nota",
          error: `La entrevista de ${username} venció y no se pudo publicar. ${plan.error}`,
        });
        continue;
      }
      if (await autoPublishBdlsInterview(db, row.id, plan.blog)) result.published.push(username);
    } catch (error) {
      await fail(error);
    }
  }
  return result;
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
