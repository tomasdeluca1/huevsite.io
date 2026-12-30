import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { sendOpsAlert } from "@/lib/ops-alert";
import { getRebillConfig, getRebillWebhookSecret, isValidRebillSignature } from "@/lib/rebill";
import { processRebillWebhook, type RebillWebhookEnvelope } from "@/lib/rebill-webhook";

export const dynamic = "force-dynamic";

const FLOW = "Rebill · webhook Pro Fundador";

export async function POST(req: NextRequest) {
  const secret = getRebillWebhookSecret();
  const config = getRebillConfig();
  if (!secret || !config) {
    return NextResponse.json({ error: "Rebill webhook is not configured" }, { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get("x-rebill-signature");
  if (!isValidRebillSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: RebillWebhookEnvelope;
  try {
    payload = JSON.parse(rawBody) as RebillWebhookEnvelope;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const result = await processRebillWebhook(createServiceRoleClient(), payload);
    if (result.status >= 500) {
      await sendOpsAlert({
        flow: FLOW,
        service: "rebill",
        httpStatus: result.status,
        error: String(result.body.error || "webhook processing failed"),
      });
    }
    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    await sendOpsAlert({
      flow: FLOW,
      service: "rebill",
      error,
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
