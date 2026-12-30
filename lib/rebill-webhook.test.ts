import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test, { type TestContext } from "node:test";
import { NextRequest } from "next/server";

const userId = "f3eb3815-eea6-45a3-b981-b3b29a9f0ac2";
const signingSecret = "whsec_" + "cd".repeat(32);

function sign(body: string) {
  return createHmac("sha256", signingSecret).update(body).digest("hex");
}

async function loadWebhook(t: TestContext) {
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
    REBILL_API_KEY: "sk_test",
    REBILL_PLAN_ID: "pln_fundador",
    REBILL_WEBHOOK_SIGNING_SECRET: signingSecret,
    NOTIFY_EMAIL: "",
  };
  t.after(() => { process.env = env; });

  const profile = {
    id: userId,
    subscription_tier: "free",
    pro_since: null as string | null,
    pro_fundador: false,
    rebill_subscription_id: null as string | null,
    rebill_customer_id: null as string | null,
    is_lifetime: false,
    lemon_squeezy_subscription_id: null as string | null,
  };
  const events = new Set<string>();
  const sessions = [{ payment_link_id: "pl_1", user_id: userId }];

  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.origin === "https://api.rebill.com") {
      if (url.pathname === "/v3/payments/pay_1") {
        return Response.json({
          id: "pay_1",
          status: "approved",
          amount: 29,
          currency: "USD",
          subscriptionId: "sub_1",
          metadata: { user_id: userId, offer: "pro_fundador", paymentLinkId: "pl_1" },
          customer: { id: "cus_1", email: "luz@example.com" },
        });
      }
      if (url.pathname === "/v3/subscriptions/sub_1") {
        return Response.json({
          id: "sub_1",
          status: "active",
          plan: { id: "pln_fundador" },
          customer: { id: "cus_1", email: "luz@example.com" },
        });
      }
    }
    assert.equal(url.origin, "http://supabase.test");
    if (url.pathname === "/rest/v1/rebill_webhook_events") {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        if (events.has(body.log_id)) return Response.json({ code: "23505", message: "duplicate" }, { status: 409 });
        events.add(body.log_id);
        return Response.json([body]);
      }
      if (init?.method === "DELETE") return Response.json([]);
    }
    if (url.pathname === "/rest/v1/rebill_checkout_sessions") {
      return Response.json(sessions);
    }
    if (url.pathname === "/rest/v1/profiles") {
      if (init?.method === "PATCH") {
        Object.assign(profile, JSON.parse(String(init.body)));
        return Response.json([{ id: userId }]);
      }
      return Response.json([profile]);
    }
    if (url.pathname === "/rest/v1/rpc/recompute_builder_score") return Response.json(0);
    return Response.json([]);
  });

  const { POST } = await import("../app/api/webhooks/rebill/route");
  return { POST, profile, events };
}

test("rebill webhook rejects a bad signature and stays off without secrets", async (t) => {
  const env = process.env;
  process.env = { ...env, REBILL_API_KEY: "", REBILL_PLAN_ID: "", REBILL_WEBHOOK_SIGNING_SECRET: "" };
  t.after(() => { process.env = env; });
  const { POST } = await import("../app/api/webhooks/rebill/route");
  const off = await POST(new NextRequest("https://huevsite.io/api/webhooks/rebill", { method: "POST", body: "{}" }));
  assert.equal(off.status, 503);

  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    SUPABASE_SERVICE_ROLE_KEY: "k",
    REBILL_API_KEY: "sk_test",
    REBILL_PLAN_ID: "pln_fundador",
    REBILL_WEBHOOK_SIGNING_SECRET: signingSecret,
  };
  const bad = await POST(new NextRequest("https://huevsite.io/api/webhooks/rebill", {
    method: "POST",
    body: "{}",
    headers: { "x-rebill-signature": "00" },
  }));
  assert.equal(bad.status, 401);
});

test("an approved Pro Fundador payment grants Pro after re-reading Rebill, and a retry is idempotent", async (t) => {
  const { POST, profile } = await loadWebhook(t);
  const payload = {
    data: { payment: { id: "pay_1", status: "approved" }, paymentLinkId: "pl_1", subscriptionId: "sub_1" },
    webhook: { event: "payment.created", logId: "we_log_1" },
  };
  const body = JSON.stringify(payload);
  const first = await POST(new NextRequest("https://huevsite.io/api/webhooks/rebill", {
    method: "POST",
    body,
    headers: { "x-rebill-signature": sign(body) },
  }));
  assert.equal(first.status, 200);
  assert.equal(profile.subscription_tier, "pro");
  assert.equal(profile.pro_fundador, true);
  assert.equal(profile.rebill_subscription_id, "sub_1");

  const second = await POST(new NextRequest("https://huevsite.io/api/webhooks/rebill", {
    method: "POST",
    body,
    headers: { "x-rebill-signature": sign(body) },
  }));
  assert.equal(second.status, 200);
  assert.equal((await second.json()).message, "Already processed");
});
