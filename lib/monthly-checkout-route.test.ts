import "next/dist/server/node-environment";
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { requestAsyncStorage } from "next/dist/client/components/request-async-storage.external";
import { RequestAsyncStorageWrapper } from "next/dist/server/async-storage/request-async-storage-wrapper";
import { NextRequest } from "next/server";
import { GET, POST } from "../app/api/checkout/route";
import { lemonCheckoutUrl } from "./lemon-checkout-url";

const user = { id: "f3eb3815-eea6-45a3-b981-b3b29a9f0ac2", email: "builder@example.test" };

function loadCheckout(t: TestContext, profile: () => Response, method = "GET", signedIn = true, subscriptionStatus: string | number | null = "active") {
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: "test-key",
    SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key",
    LEMON_SQUEEZY_API_KEY: "test-key",
    UMAMI_WEBSITE_ID: "",
    GA4_API_SECRET: "",
  };
  if (subscriptionStatus === null) delete process.env.LEMON_SQUEEZY_API_KEY;
  t.after(() => { process.env = env; });
  const fetchMock = t.mock.method(globalThis, "fetch", async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    if (url.href === "https://api.lemonsqueezy.com/v1/subscriptions/42") {
      if (typeof subscriptionStatus === "number") return new Response(null, { status: subscriptionStatus });
      return Response.json({ data: { attributes: { status: subscriptionStatus } } });
    }
    assert.equal(url.origin, "http://supabase.test");
    if (url.pathname === "/auth/v1/user") return Response.json(user);
    assert.equal(url.pathname, "/rest/v1/profiles");
    assert.equal(url.searchParams.get("id"), `eq.${user.id}`);
    return profile();
  });
  const request = new NextRequest("https://huevsite.io/api/checkout?plan=pro&utm_source=launch&ref=builder&ab=outcome", { method });
  if (signedIn) {
    request.cookies.set("sb-supabase-auth-token", JSON.stringify({
      access_token: "mock-access-token",
      refresh_token: "mock-refresh-token",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user,
    }));
  }
  const response = RequestAsyncStorageWrapper.wrap(requestAsyncStorage, { req: request },
    () => (method === "POST" ? POST : GET)(request));
  return { response, fetchMock };
}

for (const method of ["GET", "POST"]) {
  test(`monthly checkout ${method} redirects existing paid subscribers to the pricing notice`, async (t) => {
    const { response, fetchMock } = loadCheckout(t, () => Response.json([
      { subscription_tier: "pro", lemon_squeezy_subscription_id: "42", is_lifetime: false },
    ]), method);
    const result = await response;
    assert.equal(result.status, 303);
    assert.equal(result.headers.get("cache-control"), "no-store");
    assert.equal(result.headers.get("location"), "https://huevsite.io/precios?utm_source=launch&ref=builder&checkout=already-pro#pro");
    assert.equal(fetchMock.mock.callCount(), 3);
  });
}

const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const unpaidProfiles = [
  ["referral Pro", { subscription_tier: "pro", referral_reward_expires_at: tomorrow, lemon_squeezy_subscription_id: null }],
  ["referral Pro and an expired subscription ID", { subscription_tier: "pro", referral_reward_expires_at: tomorrow, lemon_squeezy_subscription_id: "42" }],
  ["an active app trial", { subscription_tier: "free", free_trial_ends_at: tomorrow, lemon_squeezy_subscription_id: null }],
] as const;
for (const [label, profile] of unpaidProfiles) {
  test(`monthly checkout remains available with ${label}`, async (t) => {
    const { response } = loadCheckout(t, () => Response.json([
      { is_lifetime: false, ...profile },
    ]), "GET", true, "expired");
    const result = await response;
    assert.equal(result.status, 303);
    const checkout = new URL(result.headers.get("location")!);
    const hostedCheckout = new URL(lemonCheckoutUrl);
    assert.equal(checkout.origin + checkout.pathname, hostedCheckout.origin + hostedCheckout.pathname);
    assert.equal(checkout.searchParams.get("checkout[custom][user_id]"), user.id);
    assert.equal(checkout.searchParams.get("checkout[custom][utm_source]"), "launch");
    assert.equal(checkout.searchParams.get("checkout[custom][ref]"), "builder");
    assert.equal(checkout.searchParams.get("checkout[custom][ab]"), "outcome");
  });
}

test("monthly checkout blocks a second checkout during subscription payment retries", async (t) => {
  const { response } = loadCheckout(t, () => Response.json([
    { subscription_tier: "pro", lemon_squeezy_subscription_id: "42", is_lifetime: false },
  ]), "GET", true, "past_due");
  const result = await response;
  assert.equal(result.status, 303);
  assert.match(result.headers.get("location")!, /checkout=already-pro#pro$/);
});

test("monthly checkout preserves the guest login return without checking a profile", async (t) => {
  const { response, fetchMock } = loadCheckout(t, () => assert.fail("Unexpected profile read"), "GET", false);
  const result = await response;
  assert.equal(result.status, 303);
  const login = new URL(result.headers.get("location")!);
  assert.equal(login.pathname, "/login");
  assert.equal(login.searchParams.get("next"), "/api/checkout?utm_source=launch&ref=builder&plan=pro&ab=outcome");
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("monthly checkout still stops when the profile read fails", async (t) => {
  const { response } = loadCheckout(t, () => Response.json({ code: "42501" }, { status: 403 }));
  const result = await response;
  assert.equal(result.status, 503);
  assert.equal(result.headers.get("location"), null);
});

for (const [reason, lookup] of [["the Lemon API key is absent", null], ["Lemon returns an error", 503]] as const) {
  test(`monthly checkout remains available with a stored subscription ID when ${reason}`, async (t) => {
    const { response, fetchMock } = loadCheckout(t, () => Response.json([
      { subscription_tier: "free", lemon_squeezy_subscription_id: "42", is_lifetime: false },
    ]), "GET", true, lookup);
    const result = await response;
    assert.equal(result.status, 303);
    assert.equal(new URL(result.headers.get("location")!).pathname, new URL(lemonCheckoutUrl).pathname);
    assert.equal(fetchMock.mock.callCount(), lookup === null ? 2 : 3);
  });
}
