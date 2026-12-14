import "next/dist/server/node-environment";
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { requestAsyncStorage } from "next/dist/client/components/request-async-storage.external";
import { RequestAsyncStorageWrapper } from "next/dist/server/async-storage/request-async-storage-wrapper";
import { NextRequest } from "next/server";
import { GET } from "../app/api/checkout/yearly/route";
import { yearlyCheckoutFromOnboarding } from "./pro-yearly";
import { getPricingUser } from "./pricing-user";

const user = { id: "f3eb3815-eea6-45a3-b981-b3b29a9f0ac2", email: "builder@example.test" };

function loadCheckout(t: TestContext, profile: () => Response, signedIn = true, action: "checkout" | "pricing" = "checkout") {
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: "test-key",
    SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key",
    LEMON_SQUEEZY_API_KEY: "test-key",
    LEMON_SQUEEZY_STORE_ID: "21",
    LEMON_SQUEEZY_YEARLY_VARIANT_ID: "42",
  };
  t.after(() => { process.env = env; });
  const fetchMock = t.mock.method(globalThis, "fetch", async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    if (url.href === "https://api.lemonsqueezy.com/v1/checkouts") {
      return Response.json({ data: { attributes: { url: "https://huevsite.lemonsqueezy.com/checkout/buy/123" } } });
    }
    assert.equal(url.origin, "http://supabase.test");
    if (url.pathname === "/auth/v1/user") return Response.json(user);
    assert.equal(url.pathname, "/rest/v1/profiles");
    assert.equal(url.searchParams.get("id"), `eq.${user.id}`);
    return profile();
  });
  const request = new NextRequest("https://huevsite.io/api/checkout/yearly?utm_source=launch&ref=builder&next=https://other.test");
  if (signedIn) {
    request.cookies.set("sb-supabase-auth-token", JSON.stringify({
      access_token: "mock-access-token",
      refresh_token: "mock-refresh-token",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user,
    }));
  }
  const withRequest = <T,>(handler: () => T) =>
    RequestAsyncStorageWrapper.wrap(requestAsyncStorage, { req: request }, handler);
  return { withRequest, request, fetchMock, response: action === "checkout" ? withRequest(() => GET(request)) : null };
}

test("yearly checkout sends a new account through onboarding and preserves only recognized attribution on return", async (t) => {
  const { response, fetchMock } = loadCheckout(t, () => Response.json([]));
  const result = await response!;
  assert.equal(result.status, 307);
  assert.equal(fetchMock.mock.callCount(), 2);
  const onboarding = new URL(result.headers.get("location")!);
  assert.equal(onboarding.pathname, "/onboarding");
  assert.equal(onboarding.search, "?checkout=yearly&utm_source=launch&ref=builder");
  assert.equal(yearlyCheckoutFromOnboarding(onboarding.searchParams), "/api/checkout/yearly?utm_source=launch&ref=builder");
  assert.equal(yearlyCheckoutFromOnboarding(new URLSearchParams("checkout=https://other.test")), undefined);
});

test("yearly checkout redirects guests to login without losing their selection", async (t) => {
  const { response, fetchMock } = loadCheckout(t, () => assert.fail("Unexpected profile read"), false);
  const result = await response!;
  assert.equal(result.status, 307);
  assert.equal(fetchMock.mock.callCount(), 0);
  const login = new URL(result.headers.get("location")!);
  assert.equal(login.pathname, "/login");
  assert.equal(login.searchParams.get("next"), "/api/checkout/yearly?utm_source=launch&ref=builder");
});

test("yearly checkout does not send a failed profile read through onboarding", async (t) => {
  const { response, fetchMock } = loadCheckout(t, () => Response.json(
    { code: "42501", message: "permission denied for table profiles" },
    { status: 403 },
  ));
  assert.equal((await response!).status, 503);
  assert.equal(fetchMock.mock.callCount(), 2);
});

test("referral Pro without a Lemon subscription is still eligible on pricing and for yearly checkout", async (t) => {
  const { withRequest, request, fetchMock } = loadCheckout(t, () => Response.json([
    { subscription_tier: "pro", lemon_squeezy_subscription_id: null, is_lifetime: false },
  ]), true, "pricing");
  const pricingUser = await withRequest(getPricingUser);
  assert.equal(pricingUser?.proCheckoutStatus, "eligible");
  assert.equal(pricingUser?.canClaimFreeTrial, false);
  const result = await withRequest(() => GET(request));
  assert.equal(result.status, 302);
  assert.equal(result.headers.get("location"), "https://huevsite.lemonsqueezy.com/checkout/buy/123");
  assert.equal(fetchMock.mock.callCount(), 5);
});

test("pricing does not offer an extra trial for time-limited Pro access or a used trial", async (t) => {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  let access: { referral_reward_expires_at?: string; free_trial_ends_at?: string; free_trial_claimed_at?: string };
  const { withRequest } = loadCheckout(t, () => Response.json([
    { subscription_tier: "free", lemon_squeezy_subscription_id: null, is_lifetime: false, ...access },
  ]), true, "pricing");

  for (access of [
    { referral_reward_expires_at: tomorrow },
    { free_trial_ends_at: tomorrow },
    { free_trial_claimed_at: "2026-03-27T00:00:00Z" },
  ]) {
    const pricingUser = await withRequest(getPricingUser);
    assert.equal(pricingUser?.proCheckoutStatus, "eligible");
    assert.equal(pricingUser?.canClaimFreeTrial, false);
  }
});

test("yearly checkout redirects an existing subscriber to the pricing notice without creating a checkout", async (t) => {
  const { response, fetchMock } = loadCheckout(t, () => Response.json([
    { subscription_tier: "pro", lemon_squeezy_subscription_id: "42", is_lifetime: false },
  ]));
  const result = await response!;
  assert.equal(result.status, 307);
  assert.equal(fetchMock.mock.callCount(), 2);
  assert.equal(result.headers.get("location"), "https://huevsite.io/precios?utm_source=launch&ref=builder&checkout=already-pro#pro");
});
