import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

type ProCheckoutStatus = "eligible" | "subscribed" | "lifetime" | "unavailable";

export type PricingUser = {
  id: string;
  email?: string;
  proCheckoutStatus: ProCheckoutStatus;
};

export async function getProCheckoutStatus(authenticatedUserId: string): Promise<ProCheckoutStatus | "no-profile"> {
  // The billing ID is not readable by the browser role. Both callers authenticate first.
  const { data: profile, error } = await createServiceRoleClient()
    .from("profiles")
    .select("subscription_tier, lemon_squeezy_subscription_id, is_lifetime")
    .eq("id", authenticatedUserId)
    .maybeSingle();

  if (error) return "unavailable";
  if (!profile) return "no-profile";
  if (profile.is_lifetime) return "lifetime";
  return profile.subscription_tier === "pro" && profile.lemon_squeezy_subscription_id
    ? "subscribed"
    : "eligible";
}

export async function getPricingUser(): Promise<PricingUser | null> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const status = await getProCheckoutStatus(user.id);
  return {
    id: user.id,
    email: user.email,
    proCheckoutStatus: status === "no-profile" ? "eligible" : status,
  };
}
