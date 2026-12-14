import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { hasActiveProSubscription } from "@/lib/lemon-purchases";
import { getFreeTrialState, hasProAccess } from "@/lib/pro-access";

type ProCheckoutStatus = "eligible" | "subscribed" | "lifetime" | "unavailable" | "subscription-unverified";

export type PricingUser = {
  proCheckoutStatus: ProCheckoutStatus;
  canClaimFreeTrial: boolean;
};

export async function getProCheckoutState(authenticatedUserId: string): Promise<{
  status: ProCheckoutStatus | "no-profile";
  canClaimFreeTrial: boolean;
}> {
  // The billing ID is not readable by the browser role. Callers authenticate first.
  const { data: profile, error } = await createServiceRoleClient()
    .from("profiles")
    .select("subscription_tier, lemon_squeezy_subscription_id, is_lifetime, pro_since, referral_reward_expires_at, free_trial_claimed_at, free_trial_ends_at")
    .eq("id", authenticatedUserId)
    .maybeSingle();

  if (error) return { status: "unavailable", canClaimFreeTrial: false };
  if (!profile) return { status: "no-profile", canClaimFreeTrial: true };
  if (profile.is_lifetime) return { status: "lifetime", canClaimFreeTrial: false };
  const subscribed = await hasActiveProSubscription(profile.lemon_squeezy_subscription_id, { includePastDue: true });
  if (subscribed === null) return { status: "subscription-unverified", canClaimFreeTrial: false };
  if (subscribed) return { status: "subscribed", canClaimFreeTrial: false };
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
