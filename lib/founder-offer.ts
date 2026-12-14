import { buildLemonCheckoutUrl, lemonLifetimeCheckoutUrl, withCheckoutSuccess } from "@/lib/lemon-checkout-url";
import type { CheckoutAttribution } from "@/lib/checkout-attribution";
import type { HeroVariant } from "@/lib/checkout-intent";

export const FOUNDER_LAUNCH_PRICE = 79;
export const FOUNDER_NEXT_PRICE_USD = 129;
export const FOUNDER_PRICE_CUTOFF = Date.parse("2027-01-01T00:00:00-03:00");

export interface FounderOffer {
  price: number;
  launchPriceActive: boolean;
  available: boolean;
}

function founderCheckout(now: number) {
  const launchPriceActive = now < FOUNDER_PRICE_CUTOFF;
  const price = launchPriceActive ? FOUNDER_LAUNCH_PRICE : FOUNDER_NEXT_PRICE_USD;
  const nextUrl = (process.env.LEMON_FOUNDER_129_CHECKOUT_URL ||
    process.env.NEXT_PUBLIC_LEMON_FOUNDER_129_CHECKOUT_URL)?.trim();
  const nextVariant = process.env.LEMON_FOUNDER_129_VARIANT_ID?.trim();
  const nextCheckout = nextVariant && nextUrl && nextUrl !== lemonLifetimeCheckoutUrl ? nextUrl : null;
  const checkoutUrl = launchPriceActive ? lemonLifetimeCheckoutUrl : nextCheckout;
  return { price, launchPriceActive, checkoutUrl };
}

export function resolveFounderOffer(now = Date.now()): FounderOffer {
  const { price, launchPriceActive, checkoutUrl } = founderCheckout(now);
  return { price, launchPriceActive, available: !!checkoutUrl };
}

export function resolveFounderCheckoutUrl(
  user: { id: string; email?: string | null },
  attribution?: CheckoutAttribution | null,
  ab?: HeroVariant | null,
  now = Date.now(),
): string | null {
  const { checkoutUrl, price } = founderCheckout(now);
  if (!checkoutUrl) return null;
  return withCheckoutSuccess(
    buildLemonCheckoutUrl(user.id, user.email, checkoutUrl, attribution, ab),
    "founder",
    price,
  );
}
