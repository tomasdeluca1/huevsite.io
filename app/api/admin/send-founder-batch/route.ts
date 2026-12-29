import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { render } from "@react-email/render";
import React from "react";
import { FounderBatchEmail } from "@/components/emails/FounderBatchEmail";
import { emailFrom, emailReplyTo } from "@/lib/email-from";
import { marketingUnsubscribe } from "@/lib/email-compliance";
import { isEmailSuppressed, listSuppressedEmails } from "@/lib/email-suppression";
import { listAllAuthUsers } from "@/lib/list-auth-users";
import { resolveFounderOffer } from "@/lib/founder-offer";
import { founderEmailCopy } from "@/lib/founder-email";
import { captureApiError, withApiMonitoring } from "@/lib/observability/sentry-api";

export const dynamic = "force-dynamic";
// Full-base send: ~240 eligible × (100ms throttle + Resend latency) ≈ 50s+,
// so 60s risked a mid-send kill. 300s is within both Hobby and Pro limits.
export const maxDuration = 300;

const resend = new Resend(process.env.RESEND_API_KEY);
const UNSUB_MARKER = "__UNSUB_URL__";

/**
 * GET /api/admin/send-founder-batch — one-time Founder campaign.
 *  - secret=<ADMIN_SECRET>  required
 *  - preview=1              render + count recipients + current price, send nothing
 *  - test_email=<addr>      send only to this address
 *  - start_page=N           catch-up support (skip already-sent pages of 50)
 * Excludes users with lifetime access and unsubscribed users.
 */
export const GET = withApiMonitoring({ route: "/api/admin/send-founder-batch", method: "GET" }, async (request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url);
    const secret = searchParams.get("secret");
    const preview = searchParams.get("preview") === "1";
    const testEmail = searchParams.get("test_email");
    const startPage = Math.max(1, parseInt(searchParams.get("start_page") || "1", 10) || 1);

    if (!secret || secret !== process.env.ADMIN_SECRET) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const offer = resolveFounderOffer();
    if (!preview && !offer.available) {
      return NextResponse.json({ error: "Founder checkout unavailable. Refusing to send." }, { status: 503 });
    }

    const htmlTemplate = await render(
      React.createElement(FounderBatchEmail, {
        offer,
        unsubscribeUrl: UNSUB_MARKER,
      })
    );

    const subject = `Founder: Pro para siempre por ${founderEmailCopy(offer).priceLabel}`;
    const from = emailFrom();

    const supabase = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const { data: profs } = await supabase
      .from("profiles")
      .select("id, username, community_digest_unsubscribed, is_lifetime")
      .not("username", "is", null);
    const profMap = new Map((profs || []).map((p) => [p.id, p]));
    const suppressed = await listSuppressedEmails(supabase);

    const isEligible = (u: { id: string; email?: string | null }) => {
      const p = profMap.get(u.id);
      // Skip users who already have lifetime access.
      return (
        !!u.email &&
        !!p &&
        !p.community_digest_unsubscribed &&
        !p.is_lifetime &&
        !isEmailSuppressed(suppressed, u.email)
      );
    };

    if (preview) {
      const authUsers = await listAllAuthUsers(supabase, startPage);
      const eligible = authUsers.filter(isEligible);
      return NextResponse.json({
        preview: true,
        startPage,
        offer,
        authUsers: authUsers.length,
        eligibleRecipients: eligible.length,
        subject,
      });
    }

    if (testEmail) {
      const mail = marketingUnsubscribe("test");
      const html = htmlTemplate.replaceAll(UNSUB_MARKER, mail.unsubscribeUrl);
      await resend.emails.send({ from, replyTo: emailReplyTo(), to: testEmail, subject, html, headers: mail.headers });
      return NextResponse.json({ success: true, test: true, sentTo: testEmail, offer });
    }

    const authUsers = await listAllAuthUsers(supabase, startPage);

    let emailsSent = 0;
    const errors: string[] = [];
    for (const u of authUsers) {
      if (!isEligible(u)) continue;
      const mail = marketingUnsubscribe(u.id);
      const html = htmlTemplate.replaceAll(UNSUB_MARKER, mail.unsubscribeUrl);
      try {
        await resend.emails.send({ from, replyTo: emailReplyTo(), to: u.email!, subject, html, headers: mail.headers });
        emailsSent++;
        await new Promise((r) => setTimeout(r, 100));
      } catch (err: any) {
        errors.push(`${u.email}: ${err?.message}`);
      }
    }

    return NextResponse.json({ success: true, emailsSent, offer, errors });
  } catch (error: any) {
    console.error("[send-founder-batch] error:", error);
    await captureApiError(error);
    return NextResponse.json({ error: error?.message || "Algo salió mal." }, { status: 500 });
  }
});
