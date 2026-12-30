import type { SupabaseClient } from "@supabase/supabase-js";
import { findUserIdByEmail } from "@/lib/find-user-by-email";
import { isUniqueViolation } from "@/lib/supabase/errors";
import { grantProFundador, revokeProFundadorIfNeeded } from "@/lib/rebill-entitlements";
import {
  getRebillConfig,
  getRebillPayment,
  getRebillSubscription,
  isProFundadorPayment,
  metadataUserId,
  paymentLinkIdFrom,
  subscriptionGrantsProFundador,
  subscriptionPlanId,
} from "@/lib/rebill";

type Db = SupabaseClient;

export type RebillWebhookEnvelope = {
  data?: Record<string, unknown>;
  webhook?: { id?: string; event?: string; logId?: string; url?: string };
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function rebillEventName(payload: RebillWebhookEnvelope): string | null {
  return str(payload.webhook?.event);
}

export function rebillLogId(payload: RebillWebhookEnvelope): string | null {
  return str(payload.webhook?.logId);
}

function paymentIdFrom(data: Record<string, unknown> | undefined): string | null {
  if (!data) return null;
  const nested = asRecord(data.payment);
  return str(nested?.id) || str(data.id);
}

function subscriptionIdFrom(data: Record<string, unknown> | undefined, payment?: Record<string, unknown> | null): string | null {
  if (payment) {
    const fromPayment = str(payment.subscriptionId);
    if (fromPayment) return fromPayment;
  }
  if (!data) return null;
  const nested = asRecord(data.subscription);
  return str(data.subscriptionId) || str(nested?.id) || str(data.id);
}

async function claimLog(db: Db, logId: string, eventName: string): Promise<"claimed" | "duplicate"> {
  const { error } = await db.from("rebill_webhook_events").insert({ log_id: logId, event_name: eventName });
  if (!error) return "claimed";
  if (isUniqueViolation(error)) return "duplicate";
  throw error;
}

async function releaseLog(db: Db, logId: string) {
  await db.from("rebill_webhook_events").delete().eq("log_id", logId);
}

async function userIdFromSession(db: Db, paymentLinkId: string | null): Promise<string | null> {
  if (!paymentLinkId) return null;
  const { data, error } = await db
    .from("rebill_checkout_sessions")
    .select("user_id")
    .eq("payment_link_id", paymentLinkId)
    .maybeSingle();
  if (error) throw error;
  return data?.user_id ?? null;
}

async function userIdFromSubscription(db: Db, subscriptionId: string | null): Promise<string | null> {
  if (!subscriptionId) return null;
  const { data, error } = await db
    .from("profiles")
    .select("id")
    .eq("rebill_subscription_id", subscriptionId)
    .maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}

async function resolveUserId(
  db: Db,
  input: {
    metadata?: unknown;
    paymentLinkId?: string | null;
    subscriptionId?: string | null;
    email?: string | null;
  },
): Promise<string | null> {
  const fromMeta = metadataUserId(input.metadata);
  if (fromMeta) {
    const { data } = await db.from("profiles").select("id").eq("id", fromMeta).maybeSingle();
    if (data?.id) return data.id;
  }
  const fromSession = await userIdFromSession(db, input.paymentLinkId ?? null);
  if (fromSession) return fromSession;
  const fromSub = await userIdFromSubscription(db, input.subscriptionId ?? null);
  if (fromSub) return fromSub;
  return findUserIdByEmail(db, input.email);
}

async function grantFromVerifiedSubscription(
  db: Db,
  subscription: Record<string, unknown>,
  userId: string,
  planId: string,
) {
  const subPlan = subscriptionPlanId(subscription);
  if (subPlan && subPlan !== planId) return { ignored: true as const, reason: "other_plan" };
  if (!subscriptionGrantsProFundador(subscription.status)) return { ignored: true as const, reason: "not_active" };
  const customer = asRecord(subscription.customer);
  await grantProFundador(db, {
    userId,
    customerId: str(customer?.id) || str(subscription.customerId),
    subscriptionId: String(subscription.id),
  });
  return { granted: true as const };
}

export async function processRebillWebhook(db: Db, payload: RebillWebhookEnvelope): Promise<{ status: number; body: Record<string, unknown> }> {
  const config = getRebillConfig();
  if (!config) return { status: 503, body: { error: "Rebill is not configured" } };

  const event = rebillEventName(payload);
  const logId = rebillLogId(payload);
  if (!event || !logId) return { status: 400, body: { error: "Missing webhook event or logId" } };

  const claimed = await claimLog(db, logId, event);
  if (claimed === "duplicate") return { status: 200, body: { message: "Already processed" } };

  try {
    const data = payload.data || {};

    if (event === "payment.created" || event === "payment.updated") {
      const paymentId = paymentIdFrom(data);
      if (!paymentId) {
        await releaseLog(db, logId);
        return { status: 400, body: { error: "Missing payment id" } };
      }
      const payment = await getRebillPayment(config.apiKey, paymentId);
      if (!isProFundadorPayment(payment, config.planId)) {
        return { status: 200, body: { message: "Payment ignored" } };
      }

      const status = String(payment.status || "");
      const subscriptionId = subscriptionIdFrom(data, payment);
      const paymentLinkId = paymentLinkIdFrom(payment, data);
      const customer = asRecord(payment.customer) || asRecord(data.customer);
      const userId = await resolveUserId(db, {
        metadata: payment.metadata,
        paymentLinkId,
        subscriptionId,
        email: str(customer?.email),
      });

      if (status === "approved") {
        if (!subscriptionId) {
          await releaseLog(db, logId);
          return { status: 500, body: { error: "Approved payment missing subscription" } };
        }
        if (!userId) {
          await releaseLog(db, logId);
          return { status: 400, body: { error: "Could not map payment to a user" } };
        }
        const subscription = await getRebillSubscription(config.apiKey, subscriptionId);
        const result = await grantFromVerifiedSubscription(db, subscription, userId, config.planId);
        return { status: 200, body: { message: "Payment processed", ...result } };
      }

      if (status === "refunded" || status === "chargeback" || status === "partially_refunded") {
        if (!userId || !subscriptionId) return { status: 200, body: { message: "Refund ignored (unmapped)" } };
        const revoked = await revokeProFundadorIfNeeded(db, { userId, subscriptionId });
        if (revoked === "unverified") {
          await releaseLog(db, logId);
          return { status: 500, body: { error: "Could not verify remaining subscription" } };
        }
        return { status: 200, body: { message: "Refund processed", revoked } };
      }

      return { status: 200, body: { message: `Payment status ${status} ignored` } };
    }

    if (event === "subscription.created" || event === "subscription.updated") {
      const subscriptionId = subscriptionIdFrom(data);
      if (!subscriptionId) {
        await releaseLog(db, logId);
        return { status: 400, body: { error: "Missing subscription id" } };
      }
      const subscription = await getRebillSubscription(config.apiKey, subscriptionId);
      const subPlan = subscriptionPlanId(subscription);
      if (subPlan && subPlan !== config.planId) {
        return { status: 200, body: { message: "Subscription ignored (other plan)" } };
      }

      const customer = asRecord(subscription.customer) || asRecord(data.customer);
      const userId = await resolveUserId(db, {
        metadata: subscription.metadata,
        subscriptionId,
        email: str(customer?.email),
      });
      if (!userId) {
        await releaseLog(db, logId);
        return { status: 400, body: { error: "Could not map subscription to a user" } };
      }

      if (subscriptionGrantsProFundador(subscription.status)) {
        await grantFromVerifiedSubscription(db, subscription, userId, config.planId);
        return { status: 200, body: { message: "Subscription grants Pro Fundador" } };
      }

      const revoked = await revokeProFundadorIfNeeded(db, { userId, subscriptionId });
      if (revoked === "unverified") {
        await releaseLog(db, logId);
        return { status: 500, body: { error: "Could not verify remaining subscription" } };
      }
      return { status: 200, body: { message: "Subscription no longer grants Pro", revoked } };
    }

    return { status: 200, body: { message: "Event ignored" } };
  } catch (error) {
    await releaseLog(db, logId).catch(() => undefined);
    throw error;
  }
}
