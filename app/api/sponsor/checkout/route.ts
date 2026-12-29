import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { bookableSponsorWeek, parseSponsor, SPONSOR_CHECKOUT_MINUTES } from "@/lib/sponsor";
import { reserveSponsor } from "@/lib/sponsor-bookings";
import { createSponsorCheckout, sponsorCheckoutConfig } from "@/lib/sponsor-checkout";
import { prepareSponsorLogo } from "@/lib/sponsor-logo";
import { sponsorLogoFolder } from "@/lib/sponsor-logo-storage";
import { withApiMonitoring } from "@/lib/observability/sentry-api";

export const POST = withApiMonitoring({ route: "/api/sponsor/checkout", method: "POST" }, async (req: NextRequest) => {
  const config = sponsorCheckoutConfig();
  if (!config) return NextResponse.json({ error: "closed" }, { status: 503 });
  const contentType = req.headers.get("content-type")?.split(";")[0]?.trim();
  const multipart = contentType === "multipart/form-data";
  if (contentType !== "application/json" && !multipart) {
    return NextResponse.json({ error: "invalid" }, { status: 415 });
  }
  if (multipart && req.headers.get("x-sponsor-upload") !== "1") {
    return NextResponse.json({ error: "invalid" }, { status: 415 });
  }

  const session = await createClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user?.email || !user.email_confirmed_at) {
    return NextResponse.json({ error: "sign_in" }, { status: 401 });
  }

  const fields: Record<string, unknown> | null = await (multipart
    ? req.formData().then((form) => Object.fromEntries(form))
    : req.json()).catch(() => null);
  const now = new Date();
  const week = bookableSponsorWeek(fields?.week, now);
  if (!fields || !week) return NextResponse.json({ error: "invalid" }, { status: 400 });

  try {
    const db = createServiceRoleClient();
    let upload: { path: string; png: Buffer } | undefined;
    if (multipart && fields.logo_file !== undefined) {
      const file = fields.logo_file;
      const png = !fields.logo_url && file instanceof File ? await prepareSponsorLogo(file) : null;
      if (!png) return NextResponse.json({ error: "invalid_logo" }, { status: 400 });
      if (png === "logo_too_large") return NextResponse.json({ error: png }, { status: 400 });
      const path = `${sponsorLogoFolder(user.id)}/${randomUUID()}.png`;
      upload = { path, png };
      fields.logo_url = db.storage.from("assets").getPublicUrl(path).data.publicUrl;
    }
    const sponsor = parseSponsor(fields);
    if (!sponsor) return NextResponse.json({ error: "invalid" }, { status: 400 });

    const expiresAt = new Date(now.getTime() + SPONSOR_CHECKOUT_MINUTES * 60_000).toISOString();
    const id = await reserveSponsor(db, {
      ...sponsor,
      week_start: week,
      buyer_id: user.id,
      checkout_expires_at: expiresAt,
    });
    if (!id) return NextResponse.json({ error: "unavailable" }, { status: 409 });
    if (upload) {
      const { error } = await db.storage.from("assets")
        .upload(upload.path, upload.png, { contentType: "image/png", upsert: false });
      if (error) {
        console.error("[sponsor] logo upload failed:", error);
        const { error: cancelError } = await db.from("sponsor_bookings")
          .update({ status: "cancelled" }).eq("id", id).eq("status", "pending");
        if (cancelError) console.error("[sponsor] could not release failed upload reservation:", cancelError);
        return NextResponse.json({ error: "logo_upload_failed" }, { status: 502 });
      }
    }
    const url = await createSponsorCheckout(config, id, user.email, expiresAt);
    return NextResponse.json({ url });
  } catch (error) {
    console.error("[sponsor] checkout failed:", error);
    return NextResponse.json({ error: "checkout_failed" }, { status: 502 });
  }
});
