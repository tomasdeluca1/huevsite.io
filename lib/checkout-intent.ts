import { attributionToQuery, type CheckoutAttribution } from "@/lib/checkout-attribution";
import { safeInternalPath } from "@/lib/safe-url";

export type CheckoutPlan = "pro" | "founder";
export type HeroVariant = "identity" | "outcome";

export function parseCheckoutPlan(value: unknown): CheckoutPlan | null {
  return value === "pro" || value === "founder" ? value : null;
}

export function parseHeroVariant(value: unknown): HeroVariant | null {
  return value === "identity" || value === "outcome" ? value : null;
}

export function checkoutPath(plan: CheckoutPlan, attribution?: CheckoutAttribution | null, ab?: HeroVariant | null): string {
  const params = new URLSearchParams(attributionToQuery(attribution));
  params.set("plan", plan);
  if (ab) params.set("ab", ab);
  return `/api/checkout?${params}`;
}

export function checkoutLoginPath(plan: CheckoutPlan, attribution?: CheckoutAttribution | null, ab?: HeroVariant | null): string {
  const next = safeInternalPath(checkoutPath(plan, attribution, ab), checkoutPath(plan, null, ab));
  return `/login?${new URLSearchParams({ next })}`;
}

export function alreadyProPricingUrl(requestUrl: string, attribution: CheckoutAttribution): URL {
  const pricing = new URL("/precios", requestUrl);
  pricing.search = attributionToQuery(attribution);
  pricing.searchParams.set("checkout", "already-pro");
  pricing.hash = "pro";
  return pricing;
}
