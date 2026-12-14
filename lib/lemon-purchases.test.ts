import assert from "node:assert/strict";
import test from "node:test";
import { confirmedFunnelPurchase, countPaidFounderOrders, founderVariantIds, recordLemonPurchase } from "./lemon-purchases";

const paidFounder = { status: "paid", first_order_item: { variant_id: founderVariantIds()[0] }, total: 7900, total_usd: 7900 };
const initialPro = { status: "paid", billing_reason: "initial", subscription_id: 42, total: 900, total_usd: 900 };

test("a confirmed purchase uses Lemon's actual amount and stable order or subscription ID", () => {
  assert.deepEqual(confirmedFunnelPurchase("order_created", "123", paidFounder, { ab: "outcome" }), {
    tier: "founder", lemonId: "123", ab: "outcome",
    analytics: { transaction_id: "lemon-order-123", currency: "USD", value: 79 },
  });
  const pro = confirmedFunnelPurchase("subscription_payment_success", "first-invoice", initialPro);
  assert.deepEqual(pro, {
    tier: "pro", lemonId: "42", ab: null,
    analytics: { transaction_id: "lemon-subscription-42", currency: "USD", value: 9 },
  });
  assert.deepEqual(confirmedFunnelPurchase("subscription_payment_success", "another-invoice", initialPro), pro);
});

test("purchase excludes trials, renewals, freebies, non-Founder orders and test sales", () => {
  assert.equal(confirmedFunnelPurchase("subscription_created", "42", { ...initialPro, status: "on_trial" }), null);
  assert.equal(confirmedFunnelPurchase("subscription_payment_success", "invoice", { ...initialPro, billing_reason: "renewal" }), null);
  assert.equal(confirmedFunnelPurchase("order_created", "123", { ...paidFounder, status: "pending" }), null);
  assert.equal(confirmedFunnelPurchase("order_created", "123", { ...paidFounder, total: 0, total_usd: 0 }), null);
  assert.equal(confirmedFunnelPurchase("order_created", "123", { ...paidFounder, first_order_item: undefined }), null);
  assert.equal(confirmedFunnelPurchase("order_created", "123", { ...paidFounder, test_mode: true }), null);
  assert.equal(confirmedFunnelPurchase("order_created", "123", paidFounder, undefined, true), null);
});

test("the live $129 Founder variant tracks lifetime revenue, not its product ID", () => {
  const $129Founder = {
    ...paidFounder, first_order_item: { variant_id: 2326874 }, total: 12900, total_usd: 12900,
  };
  assert.deepEqual(confirmedFunnelPurchase("order_created", "456", $129Founder), {
    tier: "founder", lemonId: "456", ab: null,
    analytics: { transaction_id: "lemon-order-456", currency: "USD", value: 129 },
  });
  assert.equal(confirmedFunnelPurchase("order_created", "456", {
    ...$129Founder, first_order_item: { variant_id: 1493527 },
  }), null);
});

test("only the atomic first ledger insert permits the purchase event", async () => {
  const events = new Set<string>();
  const store = {
    from(table: string) {
      assert.equal(table, "lemon_purchases");
      return {
        upsert(row: { event_name: string; lemon_id: string }, options: object) {
          assert.deepEqual(options, { onConflict: "event_name,lemon_id", ignoreDuplicates: true });
          const key = `${row.event_name}:${row.lemon_id}`;
          const first = !events.has(key);
          events.add(key);
          return { select: async () => ({ data: first ? [row] : [], error: null }) };
        },
      };
    },
  };
  const input = { userId: null, eventName: "subscription_payment_success", lemonId: "42", status: "paid" };
  assert.deepEqual(await Promise.all([recordLemonPurchase(store, input), recordLemonPurchase(store, input)]), [true, false]);
});

type LedgerRow = { lemon_id: string; event_name: string; status: string | null; variant_id: string | null };

function founderCountStore(rows: LedgerRow[]) {
  return {
    from(table: string) {
      assert.equal(table, "lemon_purchases");
      return {
        select(columns: string, options?: { count: "exact"; head: true }) {
          assert.ok(columns === "id" || columns === "lemon_id");
          let selected = rows;
          let limit = selected.length;
          return {
            eq(key: keyof LedgerRow, value: string) {
              selected = selected.filter(row => row[key] === value);
              return this;
            },
            in(key: "variant_id" | "lemon_id", values: string[]) {
              selected = selected.filter(row => row[key] !== null && values.includes(row[key]));
              return this;
            },
            order(key: "lemon_id") {
              selected = [...selected].sort((a, b) => a[key].localeCompare(b[key]));
              return this;
            },
            limit(size: number) {
              limit = size;
              return this;
            },
            gt(key: "lemon_id", after: string) {
              selected = selected.filter(row => row[key] > after);
              return this;
            },
            then(resolve: (result: { data: LedgerRow[] | null; count: number | null; error: null }) => void) {
              resolve({ data: options?.head ? null : selected.slice(0, limit), count: options?.count ? selected.length : null, error: null });
            },
          };
        },
      };
    },
  };
}

test("Founder count queries only paid orders of recognized variants, never profile grants", async () => {
  const founder = founderVariantIds()[0];
  const rows = [
    { lemon_id: "1", event_name: "order_created", status: "paid", variant_id: founder },
    { lemon_id: "2", event_name: "order_created", status: "refunded", variant_id: founder },
    { lemon_id: "3", event_name: "order_created", status: null, variant_id: founder },
    { lemon_id: "4", event_name: "order_created", status: "paid", variant_id: "not-founder" },
    { lemon_id: "5", event_name: "subscription_payment_success", status: "paid", variant_id: null },
  ];
  assert.equal(await countPaidFounderOrders(founderCountStore(rows)), 1);
});

test("Founder count includes both live Founder variants and excludes product IDs", async () => {
  const rows = ["1769406", "2326874", "1493527"].map((variant_id, index) => ({
    lemon_id: String(index), event_name: "order_created", status: "paid", variant_id,
  }));
  assert.equal(await countPaidFounderOrders(founderCountStore(rows)), 2);
});

test("a recorded refund excludes its late-arriving paid Founder order", async () => {
  const founder = founderVariantIds()[0];
  const rows = [
    { lemon_id: "1", event_name: "order_refunded", status: "refunded", variant_id: founder },
    { lemon_id: "1", event_name: "order_created", status: "paid", variant_id: founder },
    ...Array.from({ length: 100 }, (_, index) => ({
      lemon_id: String(index + 100),
      event_name: "order_created",
      status: "paid",
      variant_id: founder,
    })),
  ];
  assert.equal(await countPaidFounderOrders(founderCountStore(rows)), 100);
});
