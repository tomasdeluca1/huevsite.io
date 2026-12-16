import { attributionFromCustomData } from "@/lib/checkout-attribution";
import { parseHeroVariant, type CheckoutPlan } from "@/lib/checkout-intent";

// Keep both Founder variants recognized for orders and refunds.
const FOUNDER_LAUNCH_VARIANT_ID = "1769406";

const FOUNDER_NEXT_VARIANT_ID = "2326874";

export const FOUNDER_REFUND_BACKFILL_STATUS = "backfilled_refund";


export function founderVariantIds(): string[] {
  const ids = new Set<string>([FOUNDER_LAUNCH_VARIANT_ID, FOUNDER_NEXT_VARIANT_ID]);
  const launch = process.env.LEMON_LIFETIME_VARIANT_ID?.trim();
  const next = process.env.LEMON_FOUNDER_129_VARIANT_ID?.trim();
  if (launch) ids.add(launch);
  if (next) ids.add(next);
  return Array.from(ids);
}

export function isFounderVariant(variantId: unknown): boolean {
  if (variantId == null || variantId === "") return false;
  return founderVariantIds().includes(String(variantId));
}

export function orderVariantId(attrs: { first_order_item?: { variant_id?: unknown } } | null | undefined): string | null {
  const id = attrs?.first_order_item?.variant_id;
  if (id == null || id === "") return null;
  return String(id);
}

type LemonPayment = {
  status?: unknown;
  test_mode?: unknown;
  billing_reason?: unknown;
  subscription_id?: unknown;
  total?: unknown;
  total_usd?: unknown;
  first_order_item?: { variant_id?: unknown };
};

export function confirmedFunnelPurchase(
  event: string,
  orderId: string,
  attrs: LemonPayment,
  customData?: Record<string, unknown> | null,
  testMode?: boolean
) {
  if (testMode || attrs.test_mode === true || attrs.status !== "paid") return null;
  const totalUsd = attrs.total_usd;
  if (
    typeof attrs.total !== "number" || !Number.isSafeInteger(attrs.total) || attrs.total <= 0 ||
    typeof totalUsd !== "number" || !Number.isSafeInteger(totalUsd) || totalUsd < 0
  ) return null;

  let tier: CheckoutPlan;
  let lemonId: string;
  if (event === "order_created" && orderId && isFounderVariant(orderVariantId(attrs))) {
    tier = "founder";
    lemonId = orderId;
  } else if (
    event === "subscription_payment_success" && attrs.billing_reason === "initial" &&
    (typeof attrs.subscription_id === "number" || typeof attrs.subscription_id === "string") &&
    /^\d+$/.test(String(attrs.subscription_id))
  ) {
    tier = "pro";
    lemonId = String(attrs.subscription_id);
  } else {
    return null;
  }

  return {
    tier,
    lemonId,
    ab: parseHeroVariant(customData?.ab),
    analytics: {
      transaction_id: tier === "pro" ? `lemon-subscription-${lemonId}` : `lemon-order-${lemonId}`,
      currency: "USD",
      value: totalUsd / 100,
    },
  };
}

type PurchaseClient = {
  from: (table: string) => any;
};

export async function countPaidFounderOrders(supabase: PurchaseClient): Promise<number> {
  const variantIds = founderVariantIds();
  const pageSize = 100;
  let sold = 0;
  let after: string | undefined;
  for (;;) {
    let query = supabase
      .from("lemon_purchases")
      .select("lemon_id")
      .eq("event_name", "order_created")
      .eq("status", "paid")
      .in("variant_id", variantIds)
      .order("lemon_id")
      .limit(pageSize);
    if (after !== undefined) query = query.gt("lemon_id", after);
    const { data: orders, error }: { data: { lemon_id: string }[] | null; error: unknown } = await query;
    if (error) throw error;
    if (!orders?.length) return sold;

    const ids = orders.map(order => order.lemon_id);
    const { count: refunded, error: refundError } = await supabase
      .from("lemon_purchases")
      .select("lemon_id", { count: "exact", head: true })
      .eq("event_name", "order_refunded")
      .in("lemon_id", ids);
    if (refundError) throw refundError;

    sold += ids.length - (refunded ?? 0);
    if (ids.length < pageSize) return sold;
    after = ids[ids.length - 1];
  }
}

export async function recordLemonPurchase(
  supabase: PurchaseClient,
  input: {
    userId: string | null;
    eventName: string;
    lemonId: string;
    variantId?: string | null;
    status?: string | null;
    customData?: Record<string, unknown> | null;
  }
): Promise<boolean | null> {
  // true: primera vez que vemos este evento; false: ya estaba (reintento de Lemon);
  // null: no se pudo saber. Los efectos de una sola vez (tweet, referral) solo corren con true o null.
  if (!input.lemonId) return null;
  const attr = attributionFromCustomData(input.customData);
  try {
    const { data, error } = await supabase.from("lemon_purchases").upsert(
      {
        user_id: input.userId,
        event_name: input.eventName,
        lemon_id: input.lemonId,
        variant_id: input.variantId ?? null,
        status: input.status ?? null,
        utm_source: attr.utm_source,
        utm_medium: attr.utm_medium,
        utm_campaign: attr.utm_campaign,
        utm_content: attr.utm_content,
        ref: attr.ref,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "event_name,lemon_id", ignoreDuplicates: true }
    ).select("lemon_id");
    if (error) {
      console.error("[lemon_purchases] upsert:", error.message);
      return null;
    }
    return Array.isArray(data) ? data.length > 0 : null;
  } catch (e) {
    console.error("[lemon_purchases] upsert failed:", e);
    return null;
  }
}

export async function markLemonOrderRefunded(
  supabase: PurchaseClient,
  orderId: string,
  userId: string | null,
  variantId: string | null
): Promise<void> {
  await recordLemonPurchase(supabase, {
    userId,
    eventName: "order_refunded",
    lemonId: orderId,
    variantId,
    status: "refunded",
  });
  try {
    const { error } = await supabase
      .from("lemon_purchases")
      .update({ status: "refunded", updated_at: new Date().toISOString() })
      .in("event_name", ["order_created", "order_refunded"])
      .eq("lemon_id", orderId);
    if (error) console.error("[lemon_purchases] refund status:", error.message);
  } catch (e) {
    console.error("[lemon_purchases] refund status failed:", e);
  }
}

/** True when this order was stored as a Founder purchase (variant missing on the refund payload). */
export async function isRecordedFounderOrder(supabase: PurchaseClient, orderId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from("lemon_purchases")
      .select("variant_id")
      .eq("event_name", "order_created")
      .eq("lemon_id", orderId)
      .maybeSingle();
    if (error || !data) return false;
    return !data.variant_id || isFounderVariant(data.variant_id);
  } catch {
    return false;
  }
}

export async function founderRefundAlreadyRecorded(
  supabase: PurchaseClient,
  orderId: string
): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from("lemon_purchases")
      .select("id")
      .eq("event_name", "order_refunded")
      .eq("lemon_id", orderId)
      .eq("status", "refunded")
      .maybeSingle();
    if (error) {
      console.error("[lemon_purchases] refund lookup:", error.message);
      return false;
    }
    return !!data;
  } catch (e) {
    console.error("[lemon_purchases] refund lookup failed:", e);
    return false;
  }
}

function subscriptionGrantsPro(status: string, endsAt: string | null | undefined, includePastDue: boolean): boolean {
  return status === "active" || status === "on_trial" ||
    (includePastDue && status === "past_due") ||
    (status === "cancelled" && !!endsAt && Date.parse(endsAt) > Date.now());
}

export async function findPreferredProSubscription(
  customerId: string,
  subscriptionId: string,
  testMode: boolean,
): Promise<string | null> {
  const key = process.env.LEMON_SQUEEZY_API_KEY;
  if (!key || !/^\d+$/.test(customerId)) throw new Error("Could not verify Lemon customer subscriptions.");

  const origin = "https://api.lemonsqueezy.com";
  const pathname = `/v1/customers/${customerId}/subscriptions`;
  let next: string | null = `${origin}${pathname}?page[size]=100`;
  let alternateId: string | null = null;
  const pages = new Set<string>();
  const signal = AbortSignal.timeout(5_000);
  while (next) {
    const url = new URL(next, origin);
    if (url.origin !== origin || url.pathname !== pathname || pages.has(url.href)) {
      throw new Error("Unexpected Lemon subscription pagination link.");
    }
    pages.add(url.href);
    const res = await fetch(url, {
      headers: { Accept: "application/vnd.api+json", Authorization: `Bearer ${key}` },
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (!res.ok) throw new Error(`Lemon customer subscription lookup failed (HTTP ${res.status}).`);
    const page: {
      data: { id: string; attributes: { customer_id: number; status: string; test_mode: boolean; ends_at?: string | null } }[];
      links?: { next?: string | null };
    } = await res.json();
    for (const { id, attributes: attrs } of page.data) {
      if (/^\d+$/.test(id) &&
          String(attrs.customer_id) === customerId && attrs.test_mode === testMode &&
          subscriptionGrantsPro(attrs.status, attrs.ends_at, true)) {
        if (id === subscriptionId) return id;
        alternateId ??= id;
      }
    }
    next = page.links?.next ?? null;
  }
  return alternateId;
}

// true = subscription grants Pro, false = none, null = could not verify (retry).
export async function hasActiveProSubscription(
  subscriptionId: string | null | undefined,
  { includePastDue = false }: { includePastDue?: boolean } = {},
): Promise<boolean | null> {
  if (!subscriptionId) return false;
  const key = process.env.LEMON_SQUEEZY_API_KEY;
  if (!key) {
    console.error("[lemon] falta LEMON_SQUEEZY_API_KEY para verificar la suscripción");
    return null;
  }
  try {
    const res = await fetch(
      `https://api.lemonsqueezy.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
      {
        headers: {
          Accept: "application/vnd.api+json",
          Authorization: `Bearer ${key}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      }
    );
    if (res.status === 404) return false;
    if (!res.ok) {
      console.error("[lemon] subscription lookup status", res.status);
      return null;
    }
    const json = await res.json();
    const { status, ends_at } = json?.data?.attributes ?? {};
    if (typeof status !== "string") return null;
    return subscriptionGrantsPro(status, ends_at, includePastDue);
  } catch (e) {
    console.error("[lemon] subscription lookup failed:", e);
    return null;
  }
}
