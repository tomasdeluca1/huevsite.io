import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAvancesStore } from "@/lib/avances-builders-store";
import { BufferPostError, bufferChannelConfigured, createBufferPost, publicImageReachable } from "@/lib/buffer-post";
import { getFounderSeats } from "@/lib/founder-seats";
import { sendOpsAlert } from "@/lib/ops-alert";
import type { SocialNetwork } from "@/lib/social-deliveries";
import { sendTweet } from "@/lib/twitter";
import { resolveXHandles } from "@/lib/twitter-utils";
import {
  disabledAvancesResult,
  isAvancesAuthorized,
  isAvancesDryRun,
  isAvancesEnabled,
  redactForLog,
  runAvancesBuilders,
  type AvancesPublishers,
  type AvancesStore,
  type ChannelAttempt,
} from "@/lib/avances-builders";
import { withApiMonitoring } from "@/lib/observability/sentry-api";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Lun/mié/vie 14:00 UTC = 11:00 ART. Una pieza por corrida.
// X, LinkedIn e Instagram salen por Buffer (shareNow). X pasa por sendTweet.
// AVANCES_CRON_ENABLED tiene que ser "true" para publicar. preview=1, dry_run=1
// o AVANCES_CRON_DRY_RUN=true arman la pieza y no publican.
// Los errores de Buffer, de la imagen o de la base avisan a NOTIFY_EMAIL.

const FLOW = "Avances de builders";

async function alertOnError(network: SocialNetwork, attempt: ChannelAttempt): Promise<ChannelAttempt> {
  if (attempt.status === "error") {
    await sendOpsAlert({
      flow: FLOW,
      service: `buffer:${network}`,
      httpStatus: attempt.httpStatus,
      error: attempt.message,
    });
  }
  return attempt;
}

function store(): AvancesStore {
  const base = createSupabaseAvancesStore();
  return {
    ...base,
    async insertLog(row) {
      const saved = await base.insertLog(row);
      if (!saved.ok) {
        await sendOpsAlert({ flow: FLOW, service: "supabase", error: `social_avances_log: ${saved.code}` });
      }
      return saved;
    },
  };
}

function publishers(): AvancesPublishers {
  return {
    xConfigured: bufferChannelConfigured(process.env.BUFFER_X_CHANNEL_ID),
    linkedinConfigured: bufferChannelConfigured(process.env.BUFFER_LINKEDIN_CHANNEL_ID),
    instagramConfigured: bufferChannelConfigured(process.env.BUFFER_IG_CHANNEL_ID),
    async resolveXMention(username) {
      try {
        const mentions = await resolveXHandles([username]);
        return mentions[username] ?? null;
      } catch (error) {
        console.error("[avances-builders] resolveXHandles", redactForLog(error));
        return null;
      }
    },
    async sendTweet(text): Promise<ChannelAttempt> {
      try {
        const tweet = await sendTweet(text);
        const id = tweet?.data?.id;
        if (!id) return { status: "skipped_no_config" };
        return { status: "posted", id: String(id) };
      } catch (error) {
        const httpStatus = error instanceof BufferPostError ? error.httpStatus : null;
        return alertOnError("x", { status: "error", message: redactForLog(error), httpStatus });
      }
    },
    async postLinkedIn(text) {
      const attempt = await createBufferPost({
        channelId: process.env.BUFFER_LINKEDIN_CHANNEL_ID,
        text,
      });
      return alertOnError("linkedin", attempt);
    },
    async postInstagram({ text, imageUrl, alt }) {
      const attempt = await createBufferPost({
        channelId: process.env.BUFFER_IG_CHANNEL_ID,
        text,
        image: { url: imageUrl, alt },
        instagram: true,
      });
      return alertOnError("instagram", attempt);
    },
    async imageReachable(url) {
      const reachable = await publicImageReachable(url);
      if (!reachable) {
        await sendOpsAlert({ flow: FLOW, service: "og-image", error: "La imagen de Instagram no responde." });
      }
      return reachable;
    },
    async founderRemaining() {
      const seats = await getFounderSeats();
      return seats.remaining;
    },
  };
}

export const GET = withApiMonitoring({ route: "/api/cron/avances-builders", method: "GET" }, async (request: NextRequest) => {
  const authHeader = request.headers.get("authorization");
  const { searchParams } = new URL(request.url);
  const secret = searchParams.get("secret");
  if (!isAvancesAuthorized(authHeader, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dryRun = isAvancesDryRun({
    preview: searchParams.get("preview"),
    dryRun: searchParams.get("dry_run"),
    env: process.env.AVANCES_CRON_DRY_RUN,
  });
  const force = searchParams.get("force") === "1";
  const enabled = isAvancesEnabled(process.env.AVANCES_CRON_ENABLED);
  if (!enabled && !dryRun) {
    return NextResponse.json(disabledAvancesResult());
  }

  try {
    const result = await runAvancesBuilders({
      dryRun,
      force,
      enabled,
      store: store(),
      publishers: publishers(),
    });
    return NextResponse.json(result);
  } catch (error) {
    await sendOpsAlert({ flow: FLOW, service: "supabase", error });
    return NextResponse.json({ ok: false, error: "run_failed" }, { status: 500 });
  }
});
