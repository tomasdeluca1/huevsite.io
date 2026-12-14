import { launchWeekStart } from "@/lib/launch-week";
import { orderVariantId } from "@/lib/lemon-purchases";
import { SPONSOR_PRICE_USD, parseSponsor, type Sponsor } from "@/lib/sponsor";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

type Db = ReturnType<typeof createServiceRoleClient>;

export async function getWeekSponsor(week: string, db?: Db): Promise<Sponsor | null> {
  const start = launchWeekStart(week);
  if (!start || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const { data, error } = await (db ?? createServiceRoleClient())
    .from("sponsor_bookings")
    .select("company_name, website_url, logo_url, tagline")
    .eq("week_start", start)
    .eq("status", "paid")
    .maybeSingle();
  if (error && error.code !== "42P01" && error.code !== "PGRST205") throw error;
  return data ? parseSponsor(data) : null;
}

export async function reserveSponsor(
  db: Db,
  booking: Sponsor & { buyer_id: string; week_start: string; checkout_expires_at: string },
) {
  const { data, error } = await db.from("sponsor_bookings").insert(booking).select("id").single();
  if (error?.code === "23505") return null;
  if (error) throw error;
  return data.id as string;
}

interface OrderPayload {
  meta?: { event_name?: string; custom_data?: { sponsor_booking_id?: unknown } };
  data?: {
    id?: string;
    attributes?: {
      first_order_item?: { variant_id?: unknown };
      status?: string;
      subtotal_usd?: number;
      discount_total?: number;
    };
  };
}

export async function handleSponsorOrder(db: Db, payload: OrderPayload, variant: string | undefined) {
  const event = payload.meta?.event_name;
  if (event !== "order_created" && event !== "order_refunded") return null;

  const attrs = payload.data?.attributes;
  const bookingId = payload.meta?.custom_data?.sponsor_booking_id;
  const isSponsorVariant = Boolean(variant && orderVariantId(attrs) === variant);
  if (!isSponsorVariant && bookingId === undefined) return null;
  if (!isSponsorVariant || event === "order_refunded" || attrs?.status !== "paid") {
    return { status: 200, message: "Sponsor order ignored" };
  }

  const orderId = payload.data?.id?.toString();
  if (typeof bookingId !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(bookingId)
    || !orderId || !/^\d+$/.test(orderId)
    || attrs.subtotal_usd !== SPONSOR_PRICE_USD * 100 || attrs.discount_total !== 0) {
    return { status: 422, message: "Invalid sponsor order" };
  }

  const { data, error } = await db.from("sponsor_bookings")
    .update({ status: "paid", lemon_order_id: orderId })
    .eq("id", bookingId)
    .or(`status.eq.pending,and(status.eq.paid,lemon_order_id.eq.${orderId})`)
    .select("id,status,lemon_order_id")
    .maybeSingle();
  if (error?.code === "23505" || (!data && !error)) {
    return { status: 409, message: "Sponsor order conflicts with booking" };
  }
  if (error) throw error;
  return { status: 200, message: "Sponsor booking paid" };
}
