import { attributionFromSearchParams, attributionToQuery, type CheckoutAttribution } from "@/lib/checkout-attribution";
import { checkoutPath, parseHeroVariant } from "@/lib/checkout-intent";
import { getStoredHeroVariant } from "@/lib/track";

const ATTRIBUTION_KEY = "hv_checkout_attribution";

export function rememberCheckoutAttribution(attribution?: CheckoutAttribution | null) {
  const query = attributionToQuery(attribution);
  if (!query) return;
  try {
    window.sessionStorage.setItem(ATTRIBUTION_KEY, query);
  } catch { /* storage unavailable */ }
}

export function browserCheckoutAttribution(): CheckoutAttribution {
  const current = attributionFromSearchParams(new URLSearchParams(window.location.search));
  if (Object.keys(current).length > 0) return current;
  try {
    return attributionFromSearchParams(new URLSearchParams(window.sessionStorage.getItem(ATTRIBUTION_KEY) ?? ""));
  } catch {
    return {};
  }
}

export function openProCheckout() {
  window.location.href = checkoutPath("pro", browserCheckoutAttribution(), parseHeroVariant(getStoredHeroVariant()));
}
