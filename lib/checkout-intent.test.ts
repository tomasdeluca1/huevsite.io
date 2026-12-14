import assert from "node:assert/strict";
import test from "node:test";
import { attributionFromSearchParams } from "./checkout-attribution";
import { checkoutLoginPath, checkoutPath, parseCheckoutPlan, parseHeroVariant } from "./checkout-intent";
import { buildLemonCheckoutUrl, withCheckoutSuccess } from "./lemon-checkout-url";
import { postLoginPath } from "./post-login-path";

test("login resumes the selected paid plan with its attribution and variant", () => {
  const attribution = { utm_source: "email & friends", ref: "builder", utm_term: "portfolio" };
  for (const plan of ["founder", "pro"] as const) {
    const login = new URL(checkoutLoginPath(plan, attribution, "outcome"), "https://huevsite.io");
    const next = postLoginPath(login.searchParams.get("next"));
    assert.equal(next, checkoutPath(plan, attribution, "outcome"));
    const checkout = new URL(next, login.origin);
    assert.equal(checkout.pathname, "/api/checkout");
    assert.equal(parseCheckoutPlan(checkout.searchParams.get("plan")), plan);
    assert.equal(parseHeroVariant(checkout.searchParams.get("ab")), "outcome");
    assert.deepEqual(attributionFromSearchParams(checkout.searchParams), attribution);
  }
});

test("checkout only accepts paid plan keys and assigned variants", () => {
  assert.equal(parseCheckoutPlan("https://example.org"), null);
  assert.equal(parseCheckoutPlan("free"), null);
  assert.equal(parseHeroVariant("unassigned"), null);
});

test("the common Lemon checkout URL carries identity, attribution, variant and success redirect", () => {
  const url = new URL(withCheckoutSuccess(
    buildLemonCheckoutUrl("user", "a+b@example.org", "https://example.org/checkout?existing=1", { utm_campaign: "launch", ref: "builder" }, "identity"),
    "founder",
    79,
  ));
  assert.equal(url.searchParams.get("existing"), "1");
  assert.equal(url.searchParams.get("checkout[custom][user_id]"), "user");
  assert.equal(url.searchParams.get("checkout[email]"), "a+b@example.org");
  assert.equal(url.searchParams.get("checkout[custom][utm_campaign]"), "launch");
  assert.equal(url.searchParams.get("checkout[custom][ref]"), "builder");
  assert.equal(url.searchParams.get("checkout[custom][ab]"), "identity");
  const success = new URL(url.searchParams.get("checkout[product_options][redirect_url]")!);
  assert.equal(success.pathname, "/checkout/success");
  assert.equal(success.searchParams.get("plan"), "founder");
});
