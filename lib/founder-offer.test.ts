import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { resolveFounderCheckoutUrl, resolveFounderOffer } from "./founder-offer";
import { lemonLifetimeCheckoutUrl } from "./lemon-checkout-url";

const LAST_MILLISECOND = Date.parse("2027-01-01T02:59:59.999Z");
const FIRST_MILLISECOND = Date.parse("2027-01-01T03:00:00.000Z");
const NEXT_CHECKOUT = "https://example.lemonsqueezy.com/checkout/buy/founder-129";
const USER = { id: "buyer-id", email: "buyer@example.com" };

function configureCheckout(t: TestContext, url?: string, variant?: string) {
  const settings = {
    LEMON_FOUNDER_129_CHECKOUT_URL: url,
    LEMON_FOUNDER_129_VARIANT_ID: variant,
    NEXT_PUBLIC_LEMON_FOUNDER_129_CHECKOUT_URL: undefined,
  };
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

test("the offer switches at midnight in Buenos Aires, not at midnight UTC", (t) => {
  configureCheckout(t, NEXT_CHECKOUT, "123456");
  assert.deepEqual(resolveFounderOffer(Date.parse("2027-01-01T00:00:00Z")), {
    price: 79, launchPriceActive: true, available: true,
  });
  assert.deepEqual(resolveFounderOffer(LAST_MILLISECOND), {
    price: 79, launchPriceActive: true, available: true,
  });
  assert.deepEqual(resolveFounderOffer(FIRST_MILLISECOND), {
    price: 129, launchPriceActive: false, available: true,
  });
});

test("checkout selects the matching Lemon link and preserves buyer and attribution", (t) => {
  configureCheckout(t, NEXT_CHECKOUT, "123456");
  for (const [time, base, price] of [
    [LAST_MILLISECOND, lemonLifetimeCheckoutUrl, "79"],
    [FIRST_MILLISECOND, NEXT_CHECKOUT, "129"],
  ] as const) {
    const url = new URL(resolveFounderCheckoutUrl(USER, { utm_source: "newsletter" }, "outcome", time)!);
    assert.equal(url.origin + url.pathname, base);
    assert.equal(url.searchParams.get("checkout[email]"), USER.email);
    assert.equal(url.searchParams.get("checkout[custom][user_id]"), USER.id);
    assert.equal(url.searchParams.get("checkout[custom][utm_source]"), "newsletter");
    assert.equal(url.searchParams.get("checkout[custom][ab]"), "outcome");
    const success = new URL(url.searchParams.get("checkout[product_options][redirect_url]")!);
    assert.equal(success.searchParams.get("plan"), "founder");
    assert.equal(success.searchParams.get("value"), price);
  }
});

test("after the cutoff, missing or reused checkout configuration cannot charge $79", async (t) => {
  for (const [url, variant] of [
    [undefined, "123456"],
    [NEXT_CHECKOUT, undefined],
    [lemonLifetimeCheckoutUrl, "123456"],
  ]) {
    await t.test(`url: ${url}, variant: ${variant}`, (subtest) => {
      configureCheckout(subtest, url, variant);
      assert.equal(resolveFounderOffer(FIRST_MILLISECOND).price, 129);
      assert.equal(resolveFounderOffer(FIRST_MILLISECOND).available, false);
      assert.equal(resolveFounderCheckoutUrl(USER, undefined, undefined, FIRST_MILLISECOND), null);
    });
  }
});
