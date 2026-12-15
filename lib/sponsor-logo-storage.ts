import type { SupabaseClient } from "@supabase/supabase-js";

export function sponsorLogoFolder(buyerId: string) {
  return `sponsor/${buyerId}`;
}

export async function deleteCancelledSponsorLogos(db: SupabaseClient, buyerId: string) {
  const assets = db.storage.from("assets");
  const folder = sponsorLogoFolder(buyerId);
  const prefix = assets.getPublicUrl(`${folder}/`).data.publicUrl;
  const { data, error } = await db.from("sponsor_bookings")
    .select("logo_url,status")
    .like("logo_url", `${prefix}%`)
    .or(`buyer_id.eq.${buyerId},status.in.(pending,paid)`);
  if (error?.code === "42P01" || error?.code === "PGRST205") return;
  if (error) throw error;

  const cancelled = new Set<string>();
  const retained = new Set<string>();
  for (const booking of data) {
    if (!booking.logo_url.startsWith(prefix)) continue;
    const name = booking.logo_url.slice(prefix.length).split(/[?#]/, 1)[0];
    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.png$/.test(name)) continue;
    (booking.status === "cancelled" ? cancelled : retained).add(`${folder}/${name}`);
  }

  const paths = Array.from(cancelled).filter((path) => !retained.has(path));
  if (!paths.length) return;
  const { error: removalError } = await assets.remove(paths);
  if (removalError) throw removalError;
}
