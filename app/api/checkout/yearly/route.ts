import { waitUntil } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { attributionFromSearchParams, attributionToQuery } from "@/lib/checkout-attribution";
import { parseHeroVariant } from "@/lib/checkout-intent";
import { trackFunnelEvent } from "@/lib/funnel-analytics";
import { getYearlyCheckoutConfig, yearlyCheckoutBody, yearlyCheckoutRedirect } from "@/lib/lemon-yearly-checkout";
import { yearlyCheckoutPath, yearlyOnboardingPath } from "@/lib/pro-yearly";
import { getProCheckoutState } from "@/lib/pricing-user";
import { createClient } from "@/lib/supabase/server";
import { HERO_VARIANT_KEY } from "@/lib/track";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const config = getYearlyCheckoutConfig();
  if (!config) return NextResponse.json({ error: "Yearly checkout unavailable." }, { status: 503 });

  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  const attribution = attributionFromSearchParams(req.nextUrl.searchParams);
  const ab = parseHeroVariant(req.nextUrl.searchParams.get("ab")) ?? parseHeroVariant(req.cookies.get(HERO_VARIANT_KEY)?.value);
  if (error || !user) {
    const login = new URL("/login", req.url);
    login.searchParams.set("next", yearlyCheckoutPath(attribution, ab));
    return NextResponse.redirect(login);
  }

  const { status } = await getProCheckoutState(user.id);
  if (status === "unavailable") return NextResponse.json({ error: "Could not verify current plan." }, { status: 503 });
  if (status === "no-profile") return NextResponse.redirect(new URL(yearlyOnboardingPath(attribution, ab), req.url));
  if (status === "subscribed" || status === "lifetime") {
    const pricing = new URL("/precios", req.url);
    pricing.search = attributionToQuery(attribution);
    pricing.searchParams.set("checkout", "already-pro");
    pricing.hash = "pro";
    return NextResponse.redirect(pricing, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const body = yearlyCheckoutBody(config, user, attribution, process.env.NEXT_PUBLIC_SITE_URL || "https://huevsite.io", ab);
    const response = await fetch("https://api.lemonsqueezy.com/v1/checkouts", {
      method: "POST",
      headers: {
        Accept: "application/vnd.api+json",
        "Content-Type": "application/vnd.api+json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) {
      const checkout = await response.json();
      const redirect = yearlyCheckoutRedirect(checkout?.data?.attributes?.url);
      if (redirect) {
        waitUntil(trackFunnelEvent("checkout_start", "pro", ab));
        return NextResponse.redirect(redirect, { status: 302, headers: { "Cache-Control": "no-store" } });
      }
    }
  } catch {
    return NextResponse.json({ error: "Could not start yearly checkout." }, { status: 502 });
  }
  return NextResponse.json({ error: "Could not start yearly checkout." }, { status: 502 });
}
