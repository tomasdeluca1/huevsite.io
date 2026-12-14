import { realpath, writeFile } from "node:fs/promises";
import { basename, dirname, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { attributionFromCustomData } from "@/lib/checkout-attribution";
import { findUserIdByEmail } from "@/lib/find-user-by-email";
import { FOUNDER_REFUND_BACKFILL_STATUS, isFounderVariant, orderVariantId } from "@/lib/lemon-purchases";

const API = "https://api.lemonsqueezy.com";
const TABLE = "lemon_purchases";
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export type LemonOrder = {
  id: string;
  attributes: {
    status: string;
    test_mode: boolean;
    total: number;
    refunded?: boolean;
    refunded_amount?: number;
    user_email?: string;
    first_order_item?: { variant_id: number | string };
  };
  meta?: { custom_data?: Record<string, unknown> };
};

export function founderLedgerRows(order: LemonOrder, userId: string | null = null) {
  const attrs = order.attributes;
  const variant = orderVariantId(attrs);
  if (!/^\d+$/.test(order.id) || attrs.test_mode !== false || !variant || !isFounderVariant(variant)) return [];
  if (!Number.isSafeInteger(attrs.total) || attrs.total <= 0) return [];
  if (!["paid", "refunded", "partial_refund"].includes(attrs.status)) return [];

  const common = {
    user_id: userId,
    lemon_id: order.id,
    variant_id: variant,
    ...attributionFromCustomData(order.meta?.custom_data),
  };
  const refunded = attrs.status !== "paid" || attrs.refunded === true || (attrs.refunded_amount ?? 0) > 0;
  const rows = [{ ...common, event_name: "order_created", status: refunded ? "refunded" : "paid" }];
  if (refunded) rows.push({ ...common, event_name: "order_refunded", status: FOUNDER_REFUND_BACKFILL_STATUS });
  return rows;
}

type LedgerRow = ReturnType<typeof founderLedgerRows>[number];

export function founderBackfillSql(rows: LedgerRow[]): string {
  const data = JSON.stringify(rows).replace(/\\/g, "\\\\").replace(/'/g, "''");
  return `begin;
create temp table founder_backfill on commit drop as
select * from jsonb_to_recordset(E'${data}'::jsonb) as r(
  user_id uuid, event_name text, lemon_id text, variant_id text, status text,
  utm_source text, utm_medium text, utm_campaign text, utm_content text, ref text
);
insert into public.lemon_purchases
  (user_id, event_name, lemon_id, variant_id, status, utm_source, utm_medium, utm_campaign, utm_content, ref)
select user_id, event_name, lemon_id, variant_id, status, utm_source, utm_medium, utm_campaign, utm_content, ref
from founder_backfill
on conflict (event_name, lemon_id) do nothing;
update public.lemon_purchases as p
set variant_id = b.variant_id, updated_at = now()
from founder_backfill as b
where p.event_name = b.event_name and p.lemon_id = b.lemon_id and p.variant_id is null;
update public.lemon_purchases as p
set status = 'paid', updated_at = now()
from founder_backfill as b
where b.event_name = 'order_created' and b.status = 'paid'
  and p.event_name = b.event_name and p.lemon_id = b.lemon_id and p.status is null;
update public.lemon_purchases as p
set status = 'refunded', updated_at = now()
from founder_backfill as b
where b.event_name = 'order_refunded' and p.event_name = 'order_created'
  and p.lemon_id = b.lemon_id and p.status is distinct from 'refunded';
commit;
`;
}

export async function listOrders(key: string): Promise<LemonOrder[]> {
  let next: string | null = `${API}/v1/orders?page[size]=100`;
  const pages = new Set<string>();
  const orders = new Map<string, LemonOrder>();
  while (next) {
    const url = new URL(next, API);
    if (url.origin !== API || url.pathname !== "/v1/orders" || pages.has(url.href)) {
      throw new Error("Unexpected Lemon pagination link.");
    }
    pages.add(url.href);
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/vnd.api+json", Authorization: `Bearer ${key}` },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Lemon orders GET failed (HTTP ${res.status}).`);
    const page: { data: LemonOrder[]; links?: { next?: string | null } } = await res.json();
    for (const order of page.data) orders.set(order.id, order);
    next = page.links?.next ?? null;
  }
  return Array.from(orders.values());
}

async function verifiedFounderProfile(supabase: SupabaseClient, candidate: unknown): Promise<string | null> {
  if (typeof candidate !== "string" || !UUID.test(candidate)) return null;
  const { data, error } = await supabase.from("profiles").select("id").eq("id", candidate).maybeSingle();
  if (error) throw new Error("Could not verify a Founder profile.");
  return data?.id ?? null;
}

export async function resolveFounderBuyer(supabase: SupabaseClient, order: LemonOrder): Promise<string | null> {
  const userId = await verifiedFounderProfile(supabase, order.meta?.custom_data?.user_id);
  if (userId) return userId;

  let emailMatch: string | null;
  try {
    emailMatch = await findUserIdByEmail(supabase, order.attributes.user_email);
  } catch {
    throw new Error("Could not look up a Founder buyer.");
  }
  return verifiedFounderProfile(supabase, emailMatch);
}

async function applyBackfill(orders: LemonOrder[], url: string, key: string) {
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const rows: LedgerRow[] = [];
  for (const order of orders) {
    if (!founderLedgerRows(order).length) continue;
    const userId = await resolveFounderBuyer(supabase, order);
    rows.push(...founderLedgerRows(order, userId));
  }
  await writeFounderLedger(supabase, rows);
}

export async function writeFounderLedger(supabase: SupabaseClient, rows: LedgerRow[]) {
  for (let i = 0; i < rows.length; i += 100) {
    const batch = rows.slice(i, i + 100);
    const { error } = await supabase.from(TABLE).upsert(batch, { onConflict: "event_name,lemon_id", ignoreDuplicates: true });
    if (error) throw new Error("Founder ledger insert failed.");
    for (const variant of Array.from(new Set(batch.map(row => row.variant_id)))) {
      for (const event of ["order_created", "order_refunded"]) {
        const ids = batch.filter(row => row.variant_id === variant && row.event_name === event).map(row => row.lemon_id);
        if (!ids.length) continue;
        const { error } = await supabase.from(TABLE)
          .update({ variant_id: variant, updated_at: new Date().toISOString() })
          .eq("event_name", event)
          .in("lemon_id", ids)
          .is("variant_id", null);
        if (error) throw new Error("Founder ledger variant update failed.");
      }
    }
    const paid = batch.filter(row => row.event_name === "order_created" && row.status === "paid").map(row => row.lemon_id);
    if (paid.length) {
      const { error } = await supabase.from(TABLE)
        .update({ status: "paid", updated_at: new Date().toISOString() })
        .eq("event_name", "order_created")
        .in("lemon_id", paid)
        .is("status", null);
      if (error) throw new Error("Founder ledger paid status update failed.");
    }
    const refunds = batch.filter(row => row.event_name === "order_refunded").map(row => row.lemon_id);
    if (refunds.length) {
      const { error } = await supabase.from(TABLE)
        .update({ status: "refunded", updated_at: new Date().toISOString() })
        .eq("event_name", "order_created")
        .in("lemon_id", refunds)
        .or("status.neq.refunded,status.is.null");
      if (error) throw new Error("Founder ledger refund update failed.");
    }
  }
}

async function main() {
  const { values } = parseArgs({ options: { apply: { type: "boolean" }, output: { type: "string" } } });
  const key = process.env.LEMONSQUEEZY_API_KEY || process.env.LEMON_SQUEEZY_API_KEY;
  if (!key) throw new Error("Missing LEMONSQUEEZY_API_KEY (or LEMON_SQUEEZY_API_KEY). No requests were sent.");
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (values.apply && (!supabaseUrl || !serviceRoleKey)) {
    throw new Error("--apply requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  }
  if (!values.output?.endsWith(".sql")) throw new Error("Specify --output /path/outside/the/repo.sql.");
  const path = resolve(values.output);
  const output = resolve(await realpath(dirname(path)), basename(path));
  const repo = await realpath(resolve(__dirname, ".."));
  if (output.startsWith(repo + sep)) throw new Error("Keep the SQL output outside the repository.");

  const orders = await listOrders(key);
  const rows = orders.flatMap(order => founderLedgerRows(order));
  const refunds = rows.filter(row => row.event_name === "order_refunded").length;
  await writeFile(output, founderBackfillSql(rows), { mode: 0o600, flag: "wx" });
  console.log(`Founder orders: ${rows.length - refunds}; refunded: ${refunds}; net paid: ${rows.length - 2 * refunds}.`);
  console.log(`Test-mode orders excluded: ${orders.filter(order => order.attributes.test_mode).length}. SQL written.`);
  if (values.apply && supabaseUrl && serviceRoleKey) {
    await applyBackfill(orders, supabaseUrl, serviceRoleKey);
    console.log("Founder ledger backfill applied.");
  } else {
    console.log("Dry run: Supabase was not accessed.");
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(error instanceof Error ? error.message : "Founder backfill failed.");
    process.exitCode = 1;
  });
}
