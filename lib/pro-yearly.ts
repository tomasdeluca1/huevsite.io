import { attributionFromSearchParams, attributionToQuery, type CheckoutAttribution } from "@/lib/checkout-attribution";
import { parseHeroVariant, type HeroVariant } from "@/lib/checkout-intent";

export const YEARLY_PRO_PRICE = 79;

function yearlyAttributionQuery(attribution?: CheckoutAttribution | null, ab?: HeroVariant | null) {
  return [attributionToQuery(attribution), ab ? `ab=${ab}` : ""].filter(Boolean).join("&");
}

export function yearlyCheckoutPath(attribution?: CheckoutAttribution | null, ab?: HeroVariant | null) {
  const query = yearlyAttributionQuery(attribution, ab);
  return query ? `/api/checkout/yearly?${query}` : "/api/checkout/yearly";
}

export function yearlyOnboardingPath(attribution: CheckoutAttribution, ab?: HeroVariant | null) {
  const query = yearlyAttributionQuery(attribution, ab);
  return query ? `/onboarding?checkout=yearly&${query}` : "/onboarding?checkout=yearly";
}

export function yearlyCheckoutFromOnboarding(params: URLSearchParams) {
  return params.get("checkout") === "yearly"
    ? yearlyCheckoutPath(attributionFromSearchParams(params), parseHeroVariant(params.get("ab")))
    : undefined;
}
