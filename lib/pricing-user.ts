import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { isMissingColumn } from "@/lib/supabase/errors";
import { hasActiveProSubscription } from "@/lib/lemon-purchases";
import { getFreeTrialState, hasProAccess } from "@/lib/pro-access";
import { rebillSubscriptionStillGrants } from "@/lib/rebill-entitlements";

type ProCheckoutStatus = "eligible" | "subscribed" | "lifetime" | "unavailable" | "subscription-unverified";

export type PricingUser = {
  proCheckoutStatus: ProCheckoutStatus;
  canClaimFreeTrial: boolean;
};

const PROFILE_CHECKOUT_COLS =
  "subscription_tier, lemon_squeezy_subscription_id, is_lifetime, pro_since, referral_reward_expires_at, free_trial_claimed_at, free_trial_ends_at";

export async function getProCheckoutState(authenticatedUserId: string): Promise<{
  status: ProCheckoutStatus | "no-profile";
  canClaimFreeTrial: boolean;
}> {
  // The billing ID is not readable by the browser role. Callers authenticate first.
  const db = createServiceRoleClient();
  let profile: Record<string, unknown> | null = null;
  let error: { code?: string; message?: string } | null = null;
  ({ data: profile, error } = await db
    .from("profiles")
    .select(`${PROFILE_CHECKOUT_COLS}, rebill_subscription_id`)
    .eq("id", authenticatedUserId)
    .maybeSingle());
  if (error && isMissingColumn(error)) {
    ({ data: profile, error } = await db
      .from("profiles")
      .select(PROFILE_CHECKOUT_COLS)
      .eq("id", authenticatedUserId)
      .maybeSingle());
  }

  if (error) return { status: "unavailable", canClaimFreeTrial: false };
  if (!profile) return { status: "no-profile", canClaimFreeTrial: true };
  if (profile.is_lifetime) return { status: "lifetime", canClaimFreeTrial: false };
  const subscribed = await hasActiveProSubscription(profile.lemon_squeezy_subscription_id as string | null, { includePastDue: true });
  if (subscribed === null) return { status: "subscription-unverified", canClaimFreeTrial: false };
  if (subscribed) return { status: "subscribed", canClaimFreeTrial: false };
  const rebill = await rebillSubscriptionStillGrants(profile.rebill_subscription_id as string | null | undefined);
  if (rebill === null && profile.rebill_subscription_id) return { status: "subscription-unverified", canClaimFreeTrial: false };
  if (rebill) return { status: "subscribed", canClaimFreeTrial: false };
  return {
    status: "eligible",
    canClaimFreeTrial: !hasProAccess(profile) && getFreeTrialState(profile).eligible,
  };
}

export async function getPricingUser(): Promise<PricingUser | null> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { status, canClaimFreeTrial } = await getProCheckoutState(user.id);
  return {
    proCheckoutStatus: status === "no-profile" ? "eligible" : status,
    canClaimFreeTrial,
  };
}
