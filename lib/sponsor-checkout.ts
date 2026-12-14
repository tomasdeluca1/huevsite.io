import { sponsorUrl } from "@/lib/sponsor";

export function sponsorCheckoutConfig() {
  const variant = process.env.LEMON_SPONSOR_VARIANT_ID;
  const store = process.env.LEMON_SQUEEZY_STORE_ID;
  const key = process.env.LEMON_SQUEEZY_API_KEY;
  return variant && store && key && process.env.LEMON_SQUEEZY_WEBHOOK_SECRET ? { variant, store, key } : null;
}

export async function createSponsorCheckout(
  config: NonNullable<ReturnType<typeof sponsorCheckoutConfig>>,
  bookingId: string,
  email: string,
  expiresAt: string,
) {
  const returnUrl = new URL("/feed/sponsor?checkout=return", process.env.NEXT_PUBLIC_SITE_URL || "https://huevsite.io");
  const res = await fetch("https://api.lemonsqueezy.com/v1/checkouts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.key}`,
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
    },
    body: JSON.stringify({
      data: {
        type: "checkouts",
        attributes: {
          expires_at: expiresAt,
          checkout_data: { email, custom: { sponsor_booking_id: bookingId } },
          checkout_options: { discount: false },
          product_options: {
            enabled_variants: [Number(config.variant)],
            redirect_url: returnUrl.href,
          },
        },
        relationships: {
          store: { data: { type: "stores", id: config.store } },
          variant: { data: { type: "variants", id: config.variant } },
        },
      },
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Lemon checkout: HTTP ${res.status}`);
  const result = await res.json();
  const url = sponsorUrl(result?.data?.attributes?.url);
  if (!url) throw new Error("Lemon checkout has no valid URL");
  return url;
}
