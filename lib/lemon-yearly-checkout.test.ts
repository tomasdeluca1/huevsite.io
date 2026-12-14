import assert from "node:assert/strict";
import test from "node:test";
import { getYearlyCheckoutConfig, yearlyCheckoutBody, yearlyCheckoutRedirect } from "./lemon-yearly-checkout";

test("yearly checkout defaults to the published variant and allows a valid override", (t) => {
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = { ...env, LEMON_SQUEEZY_API_KEY: "test-key", LEMON_SQUEEZY_STORE_ID: "21" };
  delete process.env.LEMON_SQUEEZY_YEARLY_VARIANT_ID;
  assert.equal(getYearlyCheckoutConfig()?.variantId, "1769697");

  process.env.LEMON_SQUEEZY_YEARLY_VARIANT_ID = "42";
  assert.equal(getYearlyCheckoutConfig()?.variantId, "42");
  process.env.LEMON_SQUEEZY_YEARLY_VARIANT_ID = "invalid";
  assert.equal(getYearlyCheckoutConfig(), null);

  delete process.env.LEMON_SQUEEZY_YEARLY_VARIANT_ID;
  delete process.env.LEMON_SQUEEZY_STORE_ID;
  assert.equal(getYearlyCheckoutConfig(), null);
  process.env.LEMON_SQUEEZY_STORE_ID = "21";
  delete process.env.LEMON_SQUEEZY_API_KEY;
  assert.equal(getYearlyCheckoutConfig(), null);
});

test("yearly checkout locks the yearly variant and passes subscriber identity to the existing webhook", () => {
  const { data } = yearlyCheckoutBody(
    { storeId: "21", variantId: "42" },
    { id: "profile-id", email: "buyer@example.com" },
    { utm_source: "launch", utm_term: "not persisted" },
    "https://huevsite.io",
  );
  assert.deepEqual(data.relationships, {
    store: { data: { type: "stores", id: "21" } },
    variant: { data: { type: "variants", id: "42" } },
  });
  assert.deepEqual(data.attributes.product_options, {
    enabled_variants: [42],
    redirect_url: "https://huevsite.io/checkout/success?plan=pro&value=79",
  });
  assert.deepEqual(data.attributes.checkout_data, {
    email: "buyer@example.com",
    custom: { user_id: "profile-id", utm_source: "launch" },
  });
  assert.deepEqual(data.attributes.checkout_options, { skip_trial: true });
});

test("yearly checkout redirects only to an HTTPS Lemon Squeezy host", () => {
  assert.ok(yearlyCheckoutRedirect("https://huevsite.lemonsqueezy.com/checkout/buy/123"));
  for (const url of ["http://huevsite.lemonsqueezy.com", "https://fakelemonsqueezy.com", "https://huevsite.lemonsqueezy.com.evil.test", "not a url"]) {
    assert.equal(yearlyCheckoutRedirect(url), null);
  }
});
