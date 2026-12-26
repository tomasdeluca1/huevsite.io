import React from "react";
import { sendRenderedEmail } from "@/lib/email";
import { BuilderReviewReadyEmail } from "@/components/emails/BuilderReviewReadyEmail";

export const MAX_BDLS_AUTO_REVISIONS = 2;
export const BDLS_FOLLOWUP_WINDOW_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export type ApprovePublishInput = {
  status: string;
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
  if (input.status !== "ready" && input.status !== "published") {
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
  admin_alerted_at: string | null;
};

export function followupPendingStep(
  row: Pick<FollowupInterview, "form_submitted_at">
): "form" | "review" {
  return row.form_submitted_at ? "review" : "form";
}

// Pendiente del lado del builder: falta el form, o le mandamos la nota y no la
// aprobó. Lo comparten la alerta a Tomás y los recordatorios al ganador.
export function isBdlsBuilderPending(
  row: Omit<FollowupInterview, "admin_alerted_at">,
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

export function isBdlsFollowupCandidate(
  row: FollowupInterview,
  now: Date = new Date(),
  windowDays = BDLS_FOLLOWUP_WINDOW_DAYS
): boolean {
  if (row.admin_alerted_at) return false;
  return isBdlsBuilderPending(row, now, windowDays);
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
  await sendRenderedEmail({
    to: opts.to,
    subject: "Tu nota de Builder de la Semana ya está para revisar",
    react: React.createElement(BuilderReviewReadyEmail, {
      builderName: opts.builderName,
      reviewUrl,
    }),
  });
  return true;
}
