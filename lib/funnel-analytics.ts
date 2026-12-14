import { randomUUID } from "node:crypto";
import type { CheckoutPlan, HeroVariant } from "@/lib/checkout-intent";

async function postEvent(endpoint: string | URL, body: object, provider: string, headers?: Record<string, string>) {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) console.error(`[funnel analytics] ${provider}: HTTP ${response.status}`);
  } catch {
    console.error(`[funnel analytics] ${provider} request failed`);
  }
}

export async function trackFunnelEvent(
  event: "checkout_start" | "purchase",
  tier: CheckoutPlan,
  ab: HeroVariant | null,
  purchase?: { transaction_id: string; currency: string; value: number }
) {
  const website = process.env.UMAMI_WEBSITE_ID;
  const measurementId = process.env.GA4_MEASUREMENT_ID;
  const apiSecret = process.env.GA4_API_SECRET;
  const data = { tier, ab: ab ?? "none", ...purchase };
  const requests: Promise<void>[] = [];

  if (website) {
    requests.push(postEvent("https://gateway.umami.is/api/send", {
      type: "event",
      payload: { website, hostname: "huevsite.io", url: "/api/checkout", name: event, data },
    }, "Umami", { "User-Agent": "Mozilla/5.0 (compatible; Huevsite Checkout)" }));
  }
  if (measurementId && apiSecret) {
    const url = new URL("https://www.google-analytics.com/mp/collect");
    url.search = new URLSearchParams({ measurement_id: measurementId, api_secret: apiSecret }).toString();
    requests.push(postEvent(url, {
      client_id: randomUUID(),
      events: [{
        name: event === "checkout_start" ? "begin_checkout" : event,
        params: { ...data, items: [{ item_name: tier === "founder" ? "Founder" : "Pro" }] },
      }],
    }, "GA4"));
  }
  await Promise.all(requests);
}
