import assert from "node:assert/strict";
import test from "node:test";
import { trackFunnelEvent } from "./funnel-analytics";

test("analytics is optional and configured providers receive the paid event and A/B variant", async (t) => {
  const keys = ["UMAMI_WEBSITE_ID", "GA4_MEASUREMENT_ID", "GA4_API_SECRET"] as const;
  const previous = keys.map(key => process.env[key]);
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  const payment = { transaction_id: "lemon-order-42", currency: "USD", value: 79 };
  try {
    for (const key of keys) delete process.env[key];
    await trackFunnelEvent("purchase", "founder", "outcome", payment);
    assert.equal(fetch.mock.callCount(), 0);

    for (const key of keys) process.env[key] = "test-placeholder";
    await trackFunnelEvent("purchase", "founder", "outcome", payment);
    assert.equal(fetch.mock.callCount(), 2);
    const [umami, ga4] = fetch.mock.calls.map(call => JSON.parse(String(call.arguments[1]?.body)));
    assert.equal(umami.payload.name, "purchase");
    assert.deepEqual(umami.payload.data, { tier: "founder", ab: "outcome", ...payment });
    assert.equal(ga4.events[0].params.transaction_id, payment.transaction_id);
    assert.equal(ga4.events[0].params.ab, "outcome");
  } finally {
    keys.forEach((key, i) => {
      const value = previous[i];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});
