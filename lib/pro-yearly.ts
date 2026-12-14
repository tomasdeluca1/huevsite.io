import { attributionFromSearchParams, attributionToQuery } from "@/lib/checkout-attribution";

export const YEARLY_PRO_PRICE = 79;

export function yearlyCheckoutPath(attribution: ReturnType<typeof attributionFromSearchParams>) {
  const query = attributionToQuery(attribution);
  return query ? `/api/checkout/yearly?${query}` : "/api/checkout/yearly";
}

export function yearlyOnboardingPath(attribution: ReturnType<typeof attributionFromSearchParams>) {
  const query = attributionToQuery(attribution);
  return query ? `/onboarding?checkout=yearly&${query}` : "/onboarding?checkout=yearly";
}

export function yearlyCheckoutFromOnboarding(params: URLSearchParams) {
  return params.get("checkout") === "yearly" ? yearlyCheckoutPath(attributionFromSearchParams(params)) : undefined;
}
