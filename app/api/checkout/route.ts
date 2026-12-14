import { waitUntil } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildLemonCheckoutUrl, withCheckoutSuccess } from "@/lib/lemon-checkout-url";
import { attributionFromSearchParams } from "@/lib/checkout-attribution";
import { alreadyProPricingUrl, checkoutLoginPath, parseCheckoutPlan, parseHeroVariant } from "@/lib/checkout-intent";
import { resolveFounderOffer } from "@/lib/founder-offer";
import { getFounderSeats } from "@/lib/founder-seats";
import { trackFunnelEvent } from "@/lib/funnel-analytics";
import { getProCheckoutState } from "@/lib/pricing-user";
import { HERO_VARIANT_KEY } from "@/lib/track";

export const dynamic = "force-dynamic";

async function handler(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const plan = parseCheckoutPlan(params.get("plan") ?? "pro");
  if (!plan) return NextResponse.redirect(new URL("/precios", req.url), 303);

  const attribution = attributionFromSearchParams(params);
  const ab = parseHeroVariant(params.get("ab")) ?? parseHeroVariant(req.cookies.get(HERO_VARIANT_KEY)?.value);
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.redirect(new URL(checkoutLoginPath(plan, attribution, ab), req.url), 303);
  }

  if (plan === "pro") {
    const { status } = await getProCheckoutState(user.id);
    if (status === "unavailable") return NextResponse.json({ error: "Could not verify current plan." }, { status: 503 });
    if (status === "subscribed") {
      return NextResponse.redirect(alreadyProPricingUrl(req.url, attribution), {
        status: 303,
        headers: { "Cache-Control": "no-store" },
      });
    }
  }

  const founder = plan === "founder" ? resolveFounderOffer(await getFounderSeats()) : null;
  if (founder && (founder.soldOut || !founder.checkoutUrl)) {
    return NextResponse.redirect(new URL("/precios", req.url), 303);
  }

  const url = buildLemonCheckoutUrl(user.id, user.email, founder?.checkoutUrl ?? undefined, attribution, ab);
  waitUntil(trackFunnelEvent("checkout_start", plan, ab));
  return NextResponse.redirect(withCheckoutSuccess(url, plan, founder?.price ?? 9), 303);
}

export { handler as GET, handler as POST };
