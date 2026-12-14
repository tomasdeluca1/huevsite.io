import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { bookableSponsorWeek, parseSponsor, SPONSOR_CHECKOUT_MINUTES } from "@/lib/sponsor";
import { reserveSponsor } from "@/lib/sponsor-bookings";
import { createSponsorCheckout, sponsorCheckoutConfig } from "@/lib/sponsor-checkout";

export async function POST(req: NextRequest) {
  const config = sponsorCheckoutConfig();
  if (!config) return NextResponse.json({ error: "closed" }, { status: 503 });
  if (req.headers.get("content-type") !== "application/json") {
    return NextResponse.json({ error: "invalid" }, { status: 415 });
  }

  const session = await createClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user?.email || !user.email_confirmed_at) {
    return NextResponse.json({ error: "sign_in" }, { status: 401 });
  }

  const fields = await req.json().catch(() => null);
  const now = new Date();
  const week = bookableSponsorWeek(fields?.week, now);
  const sponsor = fields && parseSponsor(fields);
  if (!week || !sponsor) return NextResponse.json({ error: "invalid" }, { status: 400 });

  try {
    const expiresAt = new Date(now.getTime() + SPONSOR_CHECKOUT_MINUTES * 60_000).toISOString();
    const id = await reserveSponsor(createServiceRoleClient(), {
      ...sponsor,
      week_start: week,
      buyer_id: user.id,
      checkout_expires_at: expiresAt,
    });
    if (!id) return NextResponse.json({ error: "unavailable" }, { status: 409 });
    const url = await createSponsorCheckout(config, id, user.email, expiresAt);
    return NextResponse.json({ url });
  } catch (error) {
    console.error("[sponsor] checkout failed:", error);
    return NextResponse.json({ error: "checkout_failed" }, { status: 502 });
  }
}
