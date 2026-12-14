import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getFreeTrialState, hasProAccess } from "@/lib/pro-access";

type ProCheckoutStatus = "eligible" | "subscribed" | "lifetime" | "unavailable";

export type PricingUser = {
  id: string;
  email?: string;
  proCheckoutStatus: ProCheckoutStatus;
  canClaimFreeTrial: boolean;
};

export async function getProCheckoutState(authenticatedUserId: string): Promise<{
  status: ProCheckoutStatus | "no-profile";
  canClaimFreeTrial: boolean;
}> {
  // The billing ID is not readable by the browser role. Both callers authenticate first.
  const { data: profile, error } = await createServiceRoleClient()
    .from("profiles")
    .select("subscription_tier, lemon_squeezy_subscription_id, is_lifetime, pro_since, referral_reward_expires_at, free_trial_claimed_at, free_trial_ends_at")
    .eq("id", authenticatedUserId)
    .maybeSingle();

  if (error) return { status: "unavailable", canClaimFreeTrial: false };
  if (!profile) return { status: "no-profile", canClaimFreeTrial: true };
  if (profile.is_lifetime) return { status: "lifetime", canClaimFreeTrial: false };
  return {
    status: profile.subscription_tier === "pro" && profile.lemon_squeezy_subscription_id ? "subscribed" : "eligible",
    canClaimFreeTrial: !hasProAccess(profile) && getFreeTrialState(profile).eligible,
  };
}

export async function getPricingUser(): Promise<PricingUser | null> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { status, canClaimFreeTrial } = await getProCheckoutState(user.id);
  return {
    id: user.id,
    email: user.email,
    proCheckoutStatus: status === "no-profile" ? "eligible" : status,
    canClaimFreeTrial,
  };
}
