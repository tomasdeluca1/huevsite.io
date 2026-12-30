import type { SupabaseClient } from "@supabase/supabase-js";
import { hasActiveProSubscription } from "@/lib/lemon-purchases";
import { scoreService } from "@/lib/score-service";
import {
  getRebillConfig,
  getRebillSubscription,
  subscriptionGrantsProFundador,
  subscriptionPlanId,
} from "@/lib/rebill";

type Db = Pick<SupabaseClient, "from">;

async function recomputeScoreSafe(userId: string) {
  try {
    await scoreService.recomputeScore(userId);
  } catch (error) {
    console.error("recompute score (non-fatal) for", userId, error);
  }
}

export async function grantProFundador(
  db: Db,
  input: { userId: string; customerId: string | null; subscriptionId: string },
): Promise<void> {
  const { data: current } = await db
    .from("profiles")
    .select("id, pro_since, is_lifetime")
    .eq("id", input.userId)
    .maybeSingle();
  if (!current) throw new Error("profile missing for Pro Fundador grant");

  const patch: Record<string, unknown> = {
    subscription_tier: "pro",
    pro_fundador: true,
    rebill_subscription_id: input.subscriptionId,
    rebill_customer_id: input.customerId,
  };
  if (!current.pro_since) patch.pro_since = new Date().toISOString();

  const { error } = await db.from("profiles").update(patch).eq("id", input.userId);
  if (error) throw error;
  await recomputeScoreSafe(input.userId);
}

export async function rebillSubscriptionStillGrants(subscriptionId: string | null | undefined): Promise<boolean | null> {
  if (!subscriptionId) return false;
  const config = getRebillConfig();
  if (!config) return null;
  try {
    const subscription = await getRebillSubscription(config.apiKey, subscriptionId);
    const planId = subscriptionPlanId(subscription);
    if (planId && planId !== config.planId) return false;
    return subscriptionGrantsProFundador(subscription.status);
  } catch (error) {
    const status = error && typeof error === "object" && "httpStatus" in error ? (error as { httpStatus: number | null }).httpStatus : null;
    if (status === 404) return false;
    return null;
  }
}

/** Baja Pro Fundador. Conserva Pro si es lifetime, si Lemon sigue activa o si otra sub de Rebill sigue viva. */
export async function revokeProFundadorIfNeeded(
  db: Db,
  input: { userId: string; subscriptionId: string },
): Promise<"kept" | "revoked" | "unverified"> {
  const { data: profile, error } = await db
    .from("profiles")
    .select("id, is_lifetime, lemon_squeezy_subscription_id, rebill_subscription_id, subscription_tier")
    .eq("id", input.userId)
    .maybeSingle();
  if (error) throw error;
  if (!profile) return "kept";

  if (profile.rebill_subscription_id && profile.rebill_subscription_id !== input.subscriptionId) {
    const other = await rebillSubscriptionStillGrants(profile.rebill_subscription_id);
    if (other === null) return "unverified";
    if (other) return "kept";
  }

  if (profile.is_lifetime) {
    const { error: clearError } = await db
      .from("profiles")
      .update({ pro_fundador: false, rebill_subscription_id: null })
      .eq("id", input.userId)
      .eq("rebill_subscription_id", input.subscriptionId);
    if (clearError) throw clearError;
    return "kept";
  }

  const lemon = await hasActiveProSubscription(profile.lemon_squeezy_subscription_id, { includePastDue: true });
  if (lemon === null) return "unverified";
  if (lemon) {
    const { error: clearError } = await db
      .from("profiles")
      .update({ pro_fundador: false, rebill_subscription_id: null })
      .eq("id", input.userId);
    if (clearError) throw clearError;
    return "kept";
  }

  const { error: revokeError } = await db
    .from("profiles")
    .update({
      subscription_tier: "free",
      pro_since: null,
      pro_fundador: false,
      rebill_subscription_id: null,
    })
    .eq("id", input.userId)
    .eq("is_lifetime", false);
  if (revokeError) throw revokeError;
  await recomputeScoreSafe(input.userId);
  return "revoked";
}
