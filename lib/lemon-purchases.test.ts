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

test("Founder count queries only paid orders of recognized variants, never profile grants", async () => {
  const rows = [
    { event_name: "order_created", status: "paid", variant_id: founderVariantIds()[0] },
    { event_name: "order_created", status: "refunded", variant_id: founderVariantIds()[0] },
    { event_name: "order_created", status: null, variant_id: founderVariantIds()[0] },
    { event_name: "order_created", status: "paid", variant_id: "not-founder" },
    { event_name: "subscription_payment_success", status: "paid", variant_id: null },
  ];
  const store = {
    from(table: string) {
      assert.equal(table, "lemon_purchases");
      return {
        select(_columns: string, options: object) {
          assert.deepEqual(options, { count: "exact", head: true });
          let selected = rows;
          return {
            eq(key: "event_name" | "status", value: string) {
              selected = selected.filter(row => row[key] === value);
              return this;
            },
            async in(key: "variant_id", values: string[]) {
              return { count: selected.filter(row => row[key] !== null && values.includes(row[key])).length, error: null };
            },
          };
        },
      };
    },
  };
  assert.equal(await countPaidFounderOrders(store), 1);
});
