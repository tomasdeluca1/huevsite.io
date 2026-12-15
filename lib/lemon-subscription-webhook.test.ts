import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test, { type TestContext } from "node:test";
import { NextRequest } from "next/server";
import { hasProAccess } from "./pro-access";

const userId = "f3eb3815-eea6-45a3-b981-b3b29a9f0ac2";
const webhookSecret = "test-webhook-secret";

async function mockWebhook(t: TestContext, isLifetime = false) {
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
    LEMON_SQUEEZY_WEBHOOK_SECRET: webhookSecret,
    LEMON_SQUEEZY_API_KEY: "test-lemon-key",
    TWITTER_API_KEY: "test",
    TWITTER_API_SECRET: "test",
    TWITTER_ACCESS_TOKEN: "test",
    TWITTER_ACCESS_SECRET: "test",
  };
  t.after(() => { process.env = env; });
  const { POST } = await import("../app/api/webhooks/lemon-squeezy/route");
  const profile = {
    id: userId,
    subscription_tier: "pro",
    pro_since: new Date().toISOString() as string | null,
    lemon_squeezy_subscription_id: "42",
    is_lifetime: isLifetime,
  };
  let lemonSubscription: Record<string, unknown> = {};
  let alternateSubscriptions: { id: string; attributes: Record<string, unknown> }[] = [];
  let alternateStatus = 200;
  const fetchMock = t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.href === "https://api.lemonsqueezy.com/v1/subscriptions/42") {
      return Response.json({ data: { attributes: lemonSubscription } });
    }
    if (url.origin === "https://api.lemonsqueezy.com" && url.pathname === "/v1/customers/123/subscriptions") {
      return Response.json({ data: alternateSubscriptions }, { status: alternateStatus });
    }
    assert.equal(url.origin, "http://supabase.test");
    switch (url.pathname) {
      case "/rest/v1/profiles": {
        const matches = Object.entries(profile).every(([key, value]) =>
          !url.searchParams.has(key) || url.searchParams.get(key) === `eq.${value}`,
        );
        if (init?.method === "PATCH") {
          if (matches) Object.assign(profile, JSON.parse(String(init.body)));
          return Response.json(matches ? [{ id: userId }] : []);
        }
        return Response.json(matches ? [profile] : []);
      }
      case "/rest/v1/rpc/recompute_builder_score":
        return Response.json(0);
      case "/rest/v1/lemon_purchases":
      case "/rest/v1/activities":
        return Response.json([]);
      default:
        return assert.fail(`Unexpected request: ${url}`);
    }
  });
  const send = async (event: string, attributes: Record<string, unknown>, id = "42", expectedStatus = 200) => {
    const body = JSON.stringify({
      meta: { event_name: event, custom_data: { user_id: userId } },
      data: { id, attributes: { customer_id: 123, ...attributes } },
    });
    const response = await POST(new NextRequest("https://huevsite.io/api/webhooks/lemon-squeezy", {
      method: "POST",
      body,
      headers: { "x-signature": createHmac("sha256", webhookSecret).update(body).digest("hex") },
    }));
    assert.equal(response.status, expectedStatus, await response.text());
  };
  return {
    send, profile, fetchMock,
    setSubscription: (attrs: Record<string, unknown>) => { lemonSubscription = attrs; },
    setAlternates: (rows: typeof alternateSubscriptions) => { alternateSubscriptions = rows; },
    setAlternateStatus: (status: number) => { alternateStatus = status; },
  };
}

for (const [interval, variant_id] of [["monthly", 10], ["yearly", 20]] as const) {
  test(`${interval} Pro survives cancellation and expires with the paid period`, async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-03-27T19:30:00Z") });
    const { send, profile, fetchMock } = await mockWebhook(t);
    const endsAt = new Date(Date.now() + (interval === "monthly" ? 30 : 365) * 86_400_000).toISOString();
    const proSince = profile.pro_since;
    await send("subscription_cancelled", { status: "cancelled", variant_id, ends_at: endsAt });
    await send("subscription_updated", { status: "cancelled", variant_id, ends_at: endsAt });
    assert.equal(fetchMock.mock.callCount(), 0);
    assert.equal(profile.subscription_tier, "pro");
    assert.equal(profile.pro_since, proSince);
    assert.equal(hasProAccess(profile), true);

    t.mock.timers.setTime(Date.parse(endsAt));
    await send("subscription_expired", { status: "expired", variant_id, ends_at: endsAt });
    assert.equal(profile.subscription_tier, "free");
    assert.equal(profile.pro_since, null);
    assert.equal(profile.lemon_squeezy_subscription_id, "42");
    assert.equal(hasProAccess(profile), false);
  });
}

test("a delayed failed renewal invoice does not revoke Pro after payment recovery", async (t) => {
  const { send, profile, fetchMock } = await mockWebhook(t);
  await send("subscription_updated", { status: "past_due" });
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal(hasProAccess(profile), true);

  await send("subscription_updated", { status: "active" });
  const callsAfterRecovery = fetchMock.mock.callCount();
  const proSince = profile.pro_since;
  await send("subscription_payment_failed", { subscription_id: 42, status: "pending" }, "9000");
  assert.equal(fetchMock.mock.callCount(), callsAfterRecovery);
  assert.equal(profile.pro_since, proSince);
  assert.equal(hasProAccess(profile), true);

  await send("subscription_updated", { status: "unpaid" });
  assert.equal(profile.subscription_tier, "free");
  assert.equal(profile.pro_since, null);
});

for (const [event, status, alternateStatus] of [
  ["subscription_expired", "expired", "active"],
  ["subscription_updated", "unpaid", "on_trial"],
  ["subscription_expired", "expired", "past_due"],
]) {
  test(`a linked subscription ending via ${event} relinks to a legacy ${alternateStatus} subscription`, async (t) => {
    const { send, profile, setAlternates } = await mockWebhook(t);
    setAlternates([
      { id: "42", attributes: { customer_id: 123, test_mode: false, status } },
      { id: "99", attributes: { customer_id: 456, test_mode: false, status: "active" } },
      { id: "77", attributes: { customer_id: 123, test_mode: true, status: "active" } },
      { id: "12", attributes: { customer_id: 123, test_mode: false, status: alternateStatus, variant_id: 5 } },
    ]);
    const proSince = profile.pro_since;
    await send(event, { status });
    assert.equal(profile.lemon_squeezy_subscription_id, "12");
    assert.equal(profile.subscription_tier, "pro");
    assert.equal(profile.pro_since, proSince);
  });
}

test("expiry relinks to a cancelled subscription only while its paid period remains", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-03-27T19:30:00Z") });
  const { send, profile, setAlternates } = await mockWebhook(t);
  setAlternates([
    { id: "13", attributes: { customer_id: 123, test_mode: false, status: "cancelled", ends_at: "2026-03-27T19:30:00Z" } },
    { id: "12", attributes: { customer_id: 123, test_mode: false, status: "cancelled", ends_at: "2026-04-03T19:30:00Z" } },
  ]);
  await send("subscription_expired", { status: "expired" });
  assert.equal(profile.lemon_squeezy_subscription_id, "12");
  assert.equal(hasProAccess(profile), true);
});

test("an inactive update for another subscription cannot overwrite the current link", async (t) => {
  const { send, profile, fetchMock } = await mockWebhook(t);
  const before = { ...profile };
  await send("subscription_updated", { status: "expired" }, "12");
  assert.deepEqual(profile, before);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("a retried unpaid event keeps a linked subscription that has recovered in Lemon", async (t) => {
  const { send, profile, setAlternates } = await mockWebhook(t);
  const before = { ...profile };
  const recovered = { id: "42", attributes: { customer_id: 123, test_mode: false, status: "active" } };
  setAlternates([recovered]);
  await send("subscription_updated", { status: "unpaid" });
  assert.deepEqual(profile, before);

  setAlternates([
    { id: "12", attributes: { customer_id: 123, test_mode: false, status: "active" } },
    recovered,
  ]);
  await send("subscription_updated", { status: "unpaid" });
  assert.deepEqual(profile, before);
});

test("a failed Lemon subscription lookup leaves access unchanged for a retry", async (t) => {
  const { send, profile, setAlternateStatus } = await mockWebhook(t);
  const before = { ...profile };
  setAlternateStatus(503);
  await send("subscription_expired", { status: "expired" }, "42", 500);
  assert.deepEqual(profile, before);
});

test("expired subscription updates and events do not revoke Founder access", async (t) => {
  const { send, profile } = await mockWebhook(t, true);
  await send("subscription_updated", { status: "expired" });
  await send("subscription_expired", { status: "expired" });
  assert.equal(profile.subscription_tier, "pro");
  assert.ok(profile.pro_since);
});

test("a Founder refund keeps a cancelled subscription through grace but clears Pro after grace", async (t) => {
  const { send, profile, setSubscription } = await mockWebhook(t, true);
  const order = { first_order_item: { variant_id: 1769406 } };
  setSubscription({ status: "cancelled", ends_at: new Date(Date.now() + 86_400_000).toISOString() });
  await send("order_refunded", order, "123");
  assert.equal(profile.is_lifetime, false);
  assert.equal(profile.subscription_tier, "pro");
  assert.ok(profile.pro_since);

  setSubscription({ status: "cancelled", ends_at: new Date(Date.now() - 86_400_000).toISOString() });
  await send("order_refunded", order, "234");
  assert.equal(profile.subscription_tier, "free");
  assert.equal(profile.pro_since, null);
});
