import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { render } from "@react-email/render";
import React from "react";
import { PersonalWeeklySummaryEmail } from "@/components/emails/PersonalWeeklySummaryEmail";
import { emailFrom, emailReplyTo } from "@/lib/email-from";
import { marketingUnsubscribe } from "@/lib/email-compliance";
import { listSuppressedEmails } from "@/lib/email-suppression";
import { listAllAuthUsers } from "@/lib/list-auth-users";
import { sendOpsAlert } from "@/lib/ops-alert";
import { currentLaunchWeek, hasLaunchWeekStarted } from "@/lib/launch-week";
import type { LaunchSlot } from "@/lib/launch-limit";
import { SITE_URL } from "@/lib/site-url";
import {
  botwBlockFor,
  buildPersonalSummaryEmailModel,
  isPaidProRecipient,
  launchIsProForQuota,
  personalSummaryCronDecision,
  personalSummarySkipReason,
  personalSummarySubject,
  personalSummaryWeekKey,
  shouldIncludeProFundadorOffer,
  type PersonalSummaryProfile,
} from "@/lib/personal-weekly-summary";
import { isMissingTable } from "@/lib/supabase/errors";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const FLOW = "Resumen semanal personal";
const DAY = 24 * 60 * 60 * 1000;
const LOCAL_VISITORS = '("127.0.0.1","::1","localhost")';

function authorized(request: NextRequest): boolean {
  const authHeader = request.headers.get("authorization");
  const secret = request.nextUrl.searchParams.get("secret");
  const isCron = process.env.CRON_SECRET && authHeader === `Bearer ${process.env.CRON_SECRET}`;
  const isAdminSecret = secret && secret === process.env.ADMIN_SECRET;
  return !!(isCron || isAdminSecret);
}

async function countVisits(
  supabase: { from: (table: string) => any },
  userId: string,
  sinceIso: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("analytics_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("event_type", "page_view")
    .not("visitor_id", "in", LOCAL_VISITORS)
    .gte("created_at", sinceIso);
  if (error) throw error;
  return count || 0;
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const dryRun = params.get("dry_run") === "1" || params.get("preview") === "1";
  const testEmail = params.get("test_email");
  const force = params.get("force") === "1";
  const enabled = process.env.PERSONAL_WEEKLY_SUMMARY_ENABLED === "true";
  const now = new Date();
  const decision = personalSummaryCronDecision({ now, enabled, dryRun, testEmail, force });

  if (!decision.run) {
    return NextResponse.json({ skipped: true, reason: decision.reason, enabled, dryRun: false });
  }

  const supabase = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    const weekKey = personalSummaryWeekKey(now);
    const launchWeek = currentLaunchWeek(now);
    const since7 = new Date(now.getTime() - 7 * DAY).toISOString();
    const since30 = new Date(now.getTime() - 30 * DAY).toISOString();

    const { data: profileRows, error: profileError } = await supabase
      .from("profiles")
      .select("id, username, name, community_digest_unsubscribed, is_onboarding_test_user, subscription_tier, pro_since, is_lifetime, referral_reward_expires_at, free_trial_ends_at")
      .not("username", "is", null);
    if (profileError) throw profileError;
    const profiles = new Map((profileRows || []).map((row) => [row.id, row as PersonalSummaryProfile]));

    const suppressed = await listSuppressedEmails(supabase);
    const users = await listAllAuthUsers(supabase);

    const alreadySent = new Set<string>();
    if (!dryRun && !testEmail) {
      const { data: sentRows, error: sentError } = await supabase
        .from("personal_weekly_summary_sends")
        .select("user_id")
        .eq("week_key", weekKey);
      if (sentError && !isMissingTable(sentError)) throw sentError;
      for (const row of sentRows || []) alreadySent.add(row.user_id);
    }

    const { data: launchRows } = await supabase
      .from("project_launches")
      .select("id, user_id, block_id, launch_week, launched_at, upvote_count")
      .eq("launch_week", launchWeek);
    const launchesByUser = new Map<string, { id: string; block_id: string; votes: number }>();
    for (const row of launchRows || []) {
      if (!hasLaunchWeekStarted(row.launch_week, now)) continue;
      launchesByUser.set(row.user_id, { id: row.id, block_id: row.block_id, votes: row.upvote_count || 0 });
    }

    const { data: allLaunchRows } = await supabase
      .from("project_launches")
      .select("id, user_id, launch_week, launched_at");
    const slotsByUser = new Map<string, LaunchSlot[]>();
    for (const row of allLaunchRows || []) {
      const list = slotsByUser.get(row.user_id) || [];
      list.push({ id: row.id, launch_week: row.launch_week, launched_at: row.launched_at });
      slotsByUser.set(row.user_id, list);
    }

    const skipped: Record<string, number> = {};
    const recipients: { userId: string; email: string; profile: PersonalSummaryProfile }[] = [];

    if (testEmail) {
      const sampleProfile = Array.from(profiles.values()).find((p) => p.username) || {
        id: "test",
        username: "builder",
        name: "Builder",
      };
      recipients.push({ userId: sampleProfile.id, email: testEmail, profile: sampleProfile });
    } else {
      for (const user of users) {
        const profile = profiles.get(user.id);
        const reason = personalSummarySkipReason({ user, profile, suppressed, now });
        if (reason) {
          skipped[reason] = (skipped[reason] || 0) + 1;
          continue;
        }
        if (alreadySent.has(user.id)) {
          skipped.already_sent = (skipped.already_sent || 0) + 1;
          continue;
        }
        recipients.push({ userId: user.id, email: user.email, profile: profile! });
      }
    }

    const blockIds = Array.from(launchesByUser.values()).map((row) => row.block_id);
    const titles = new Map<string, string>();
    if (blockIds.length) {
      const { data: blocks } = await supabase.from("blocks").select("id, data").in("id", blockIds);
      for (const block of blocks || []) {
        const data = block.data as { title?: string; project?: string } | null;
        titles.set(block.id, data?.title || data?.project || "tu build");
      }
    }

    const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
    let emailsSent = 0;
    const errors: { email: string; error: string }[] = [];
    const preview: Record<string, unknown>[] = [];

    for (const recipient of recipients) {
      const visits7d = recipient.profile.id === "test" ? 0 : await countVisits(supabase, recipient.userId, since7);
      const visits30d = recipient.profile.id === "test" ? 0 : await countVisits(supabase, recipient.userId, since30);
      const current = launchesByUser.get(recipient.userId);
      const botw = botwBlockFor({
        launch: current ? { title: titles.get(current.block_id) || "tu build", votes: current.votes } : null,
        launches: slotsByUser.get(recipient.userId) || [],
        isPro: launchIsProForQuota(recipient.profile),
        now,
      });
      const paidPro = isPaidProRecipient(recipient.profile);
      const mail = marketingUnsubscribe(recipient.userId === "test" ? "test" : recipient.userId);
      const model = buildPersonalSummaryEmailModel({
        siteUrl: SITE_URL,
        name: recipient.profile.name || recipient.profile.username || "builder",
        username: recipient.profile.username || "builder",
        visits7d,
        visits30d,
        botw,
        includeOffer: shouldIncludeProFundadorOffer(now, paidPro),
        unsubscribeUrl: mail.unsubscribeUrl,
      });
      const subject = personalSummarySubject(visits7d);

      if (dryRun) {
        preview.push({ email: recipient.email, subject, visits7d, visits30d, includeOffer: model.includeOffer, botw: botw.kind });
        continue;
      }

      if (!decision.send) continue;
      if (!resend) {
        errors.push({ email: recipient.email, error: "RESEND_API_KEY missing" });
        continue;
      }

      try {
        const html = await render(React.createElement(PersonalWeeklySummaryEmail, model));
        await resend.emails.send({
          from: emailFrom(),
          replyTo: emailReplyTo(),
          to: recipient.email,
          subject,
          html,
          headers: mail.headers,
        });
        emailsSent += 1;
        if (!testEmail) {
          const { error: insertError } = await supabase.from("personal_weekly_summary_sends").insert({
            user_id: recipient.userId,
            week_key: weekKey,
          });
          if (insertError && !isMissingTable(insertError)) throw insertError;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      } catch (err: unknown) {
        errors.push({ email: recipient.email, error: err instanceof Error ? err.message : "send failed" });
      }
    }

    if (errors.length) {
      await sendOpsAlert({
        flow: FLOW,
        service: "resend",
        error: `${errors.length} envíos fallaron`,
      });
    }

    return NextResponse.json({
      success: true,
      dryRun,
      test: !!testEmail,
      enabled,
      weekKey,
      recipients: recipients.length,
      emailsSent,
      skipped,
      errors,
      ...(dryRun ? { preview } : {}),
    });
  } catch (error) {
    await sendOpsAlert({ flow: FLOW, service: "supabase", error });
    return NextResponse.json({ error: error instanceof Error ? error.message : "Algo salió mal." }, { status: 500 });
  }
}
