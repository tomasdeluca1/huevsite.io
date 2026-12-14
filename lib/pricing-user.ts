import { createClient } from "@/lib/supabase/server";

export type PricingUser = {
  id: string;
  email?: string;
  proCheckoutStatus: "eligible" | "subscribed" | "unavailable";
};

export async function getPricingUser(): Promise<PricingUser | null> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("subscription_tier")
    .eq("id", user.id)
    .maybeSingle();

  return {
    id: user.id,
    email: user.email,
    proCheckoutStatus: error ? "unavailable" : profile?.subscription_tier === "pro" ? "subscribed" : "eligible",
  };
}
