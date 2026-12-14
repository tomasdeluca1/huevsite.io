import { waitUntil } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildLemonCheckoutUrl, withCheckoutSuccess } from "@/lib/lemon-checkout-url";
import { attributionFromSearchParams } from "@/lib/checkout-attribution";
import { alreadyProPricingUrl, checkoutLoginPath, parseCheckoutPlan, parseHeroVariant } from "@/lib/checkout-intent";
import { resolveFounderCheckoutUrl } from "@/lib/founder-offer";
import { trackFunnelEvent } from "@/lib/funnel-analytics";
import { getProCheckoutState } from "@/lib/pricing-user";
import { HERO_VARIANT_KEY } from "@/lib/track";

export const dynamic = "force-dynamic";

async function handler(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const plan = parseCheckoutPlan(params.get("plan") ?? "pro");
  if (!plan) return NextResponse.redirect(new URL("/precios", req.url), 303);
  const redirect = (url: string | URL) => NextResponse.redirect(url, {
    status: 303,
    headers: plan === "founder" ? { "Cache-Control": "no-store" } : undefined,
  });

  const attribution = attributionFromSearchParams(params);
  const ab = parseHeroVariant(params.get("ab")) ?? parseHeroVariant(req.cookies.get(HERO_VARIANT_KEY)?.value);
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return redirect(new URL(checkoutLoginPath(plan, attribution, ab), req.url));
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

  const url = plan === "founder"
    ? resolveFounderCheckoutUrl(user, attribution, ab)
    : withCheckoutSuccess(buildLemonCheckoutUrl(user.id, user.email, undefined, attribution, ab), plan, 9);
  if (!url) return redirect(new URL("/precios", req.url));

  waitUntil(trackFunnelEvent("checkout_start", plan, ab));
  return redirect(url);
}

export { handler as GET, handler as POST };
