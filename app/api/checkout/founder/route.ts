import { NextRequest, NextResponse } from "next/server";
import { attributionFromSearchParams } from "@/lib/checkout-attribution";
import { resolveFounderCheckoutUrl } from "@/lib/founder-offer";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  const pricing = new URL("/precios", req.url);
  pricing.search = req.nextUrl.search;

  if (error || !user) {
    const login = new URL("/login", req.url);
    login.searchParams.set("next", pricing.pathname + pricing.search);
    return NextResponse.redirect(login, { status: 302, headers: { "Cache-Control": "no-store" } });
  }

  const attribution = attributionFromSearchParams(req.nextUrl.searchParams);
  const checkout = resolveFounderCheckoutUrl(user, attribution);
  return NextResponse.redirect(checkout ?? pricing, {
    status: 302,
    headers: { "Cache-Control": "no-store" },
  });
}
