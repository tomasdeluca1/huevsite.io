import { CHECKOUT_CUSTOM_KEYS, type CheckoutAttribution } from "@/lib/checkout-attribution";
import type { HeroVariant } from "@/lib/checkout-intent";
import { YEARLY_PRO_PRICE } from "@/lib/pro-yearly";

const DEFAULT_YEARLY_VARIANT_ID = "1769697";

export function getYearlyCheckoutConfig() {
  const { LEMON_SQUEEZY_API_KEY, LEMON_SQUEEZY_STORE_ID, LEMON_SQUEEZY_YEARLY_VARIANT_ID } = process.env;
  const variantId = LEMON_SQUEEZY_YEARLY_VARIANT_ID || DEFAULT_YEARLY_VARIANT_ID;
  if (!LEMON_SQUEEZY_API_KEY || !LEMON_SQUEEZY_STORE_ID) return null;
  if (!/^[1-9]\d*$/.test(LEMON_SQUEEZY_STORE_ID) || !/^[1-9]\d*$/.test(variantId)) return null;
  return { apiKey: LEMON_SQUEEZY_API_KEY, storeId: LEMON_SQUEEZY_STORE_ID, variantId };
}

export function yearlyCheckoutBody(
  config: { storeId: string; variantId: string },
  user: { id: string; email?: string },
  attribution: CheckoutAttribution,
  origin: string,
  ab?: HeroVariant | null,
) {
  const redirect = new URL("/checkout/success", origin);
  redirect.searchParams.set("plan", "pro");
  redirect.searchParams.set("value", String(YEARLY_PRO_PRICE));
  const custom: Record<string, string> = { user_id: user.id };
  if (ab) custom.ab = ab;
  for (const key of CHECKOUT_CUSTOM_KEYS) {
    const value = attribution[key];
    if (value) custom[key] = value;
  }
  return {
    data: {
      type: "checkouts",
      attributes: {
        checkout_options: { skip_trial: true },
        product_options: {
          enabled_variants: [Number(config.variantId)],
          redirect_url: redirect.toString(),
        },
        checkout_data: { email: user.email, custom },
      },
      relationships: {
        store: { data: { type: "stores", id: config.storeId } },
        variant: { data: { type: "variants", id: config.variantId } },
      },
    },
  };
}

export function yearlyCheckoutRedirect(value: unknown): URL | null {
  if (typeof value !== "string") return null;
  try {
    const target = new URL(value);
    return target.protocol === "https:" && target.hostname.endsWith(".lemonsqueezy.com") &&
      !target.username && !target.password && !target.port ? target : null;
  } catch {
    return null;
  }
}
