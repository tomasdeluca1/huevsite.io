import { NextRequest, NextResponse } from "next/server";
import { attributionFromSearchParams } from "@/lib/checkout-attribution";
import { getYearlyCheckoutConfig, yearlyCheckoutBody, yearlyCheckoutRedirect } from "@/lib/lemon-yearly-checkout";
import { yearlyCheckoutPath, yearlyOnboardingPath } from "@/lib/pro-yearly";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const config = getYearlyCheckoutConfig();
  if (!config) return NextResponse.json({ error: "Yearly checkout unavailable." }, { status: 503 });

  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  const attribution = attributionFromSearchParams(req.nextUrl.searchParams);
  if (error || !user) {
    const login = new URL("/login", req.url);
    login.searchParams.set("next", yearlyCheckoutPath(attribution));
    return NextResponse.redirect(login);
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("subscription_tier")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) return NextResponse.json({ error: "Could not verify current plan." }, { status: 503 });
  if (!profile) return NextResponse.redirect(new URL(yearlyOnboardingPath(attribution), req.url));
  if (profile.subscription_tier === "pro") {
    return NextResponse.json({ error: "This profile already has paid Pro." }, { status: 409 });
  }

  try {
    const body = yearlyCheckoutBody(config, user, attribution, process.env.NEXT_PUBLIC_SITE_URL || "https://huevsite.io");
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
      if (redirect) return NextResponse.redirect(redirect, { status: 302, headers: { "Cache-Control": "no-store" } });
    }
  } catch {
    return NextResponse.json({ error: "Could not start yearly checkout." }, { status: 502 });
  }
  return NextResponse.json({ error: "Could not start yearly checkout." }, { status: 502 });
}
