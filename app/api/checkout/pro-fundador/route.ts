import { waitUntil } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { attributionFromSearchParams } from "@/lib/checkout-attribution";
import { alreadyProPricingUrl } from "@/lib/checkout-intent";
import { trackFunnelEvent } from "@/lib/funnel-analytics";
import { sendOpsAlert } from "@/lib/ops-alert";
import { getProCheckoutState } from "@/lib/pricing-user";
import {
  isProFundadorOfferOpen,
  proFundadorCheckoutLoginPath,
} from "@/lib/pro-fundador";
import {
  createProFundadorPaymentLink,
  getRebillConfig,
  isAllowedRebillCheckoutUrl,
  RebillApiError,
} from "@/lib/rebill";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { createClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const FLOW = "Rebill · checkout Pro Fundador";

export async function GET(req: NextRequest) {
  if (!isProFundadorOfferOpen()) {
    return NextResponse.json({ error: "La oferta Pro Fundador ya cerró." }, { status: 410 });
  }

  const config = getRebillConfig();
  if (!config) {
    return NextResponse.json({ error: "Checkout Pro Fundador no disponible." }, { status: 503 });
  }

  const attribution = attributionFromSearchParams(req.nextUrl.searchParams);
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    return NextResponse.redirect(new URL(proFundadorCheckoutLoginPath(attribution), req.url));
  }

  const { status } = await getProCheckoutState(user.id);
  if (status === "unavailable" || status === "subscription-unverified") {
    return NextResponse.json({ error: "Could not verify current plan." }, { status: 503 });
  }
  if (status === "no-profile") {
    const onboarding = new URL("/onboarding", req.url);
    onboarding.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(onboarding);
  }
  if (status === "subscribed" || status === "lifetime") {
    return NextResponse.redirect(alreadyProPricingUrl(req.url, attribution), {
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const link = await createProFundadorPaymentLink({
      apiKey: config.apiKey,
      planId: config.planId,
      userId: user.id,
      email: user.email,
      successUrl: `${SITE_URL}/checkout/success`,
      attribution,
    });
    if (!isAllowedRebillCheckoutUrl(link.url)) {
      throw new RebillApiError("unexpected checkout host", 502);
    }

    const db = createServiceRoleClient();
    const { error: sessionError } = await db.from("rebill_checkout_sessions").insert({
      user_id: user.id,
      payment_link_id: link.id,
      utm_source: attribution.utm_source ?? null,
      utm_medium: attribution.utm_medium ?? null,
      utm_campaign: attribution.utm_campaign ?? null,
      utm_content: attribution.utm_content ?? null,
    });
    if (sessionError) throw sessionError;

    waitUntil(trackFunnelEvent("checkout_start", "pro", null));
    return NextResponse.redirect(link.url, { status: 302, headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    await sendOpsAlert({
      flow: FLOW,
      service: "rebill",
      httpStatus: cause instanceof RebillApiError ? cause.httpStatus : null,
      error: cause,
    });
    return NextResponse.json({ error: "Could not start Pro Fundador checkout." }, { status: 502 });
  }
}
