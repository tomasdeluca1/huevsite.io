import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import {
  getRebillConfig,
  isAllowedRebillCheckoutUrl,
  isProFundadorPayment,
  isValidRebillSignature,
} from "./rebill";

test("Rebill stays off until API key and plan id are both set", () => {
  const env = process.env;
  process.env = { ...env, REBILL_API_KEY: "", REBILL_PLAN_ID: "" };
  assert.equal(getRebillConfig(), null);
  process.env = { ...env, REBILL_API_KEY: "sk_test", REBILL_PLAN_ID: "" };
  assert.equal(getRebillConfig(), null);
  process.env = { ...env, REBILL_API_KEY: "sk_test", REBILL_PLAN_ID: "pln_123" };
  assert.deepEqual(getRebillConfig(), { apiKey: "sk_test", planId: "pln_123" });
  process.env = env;
});

test("webhook signatures use HMAC-SHA256 of the raw body with the full whsec_ secret", () => {
  const secret = "whsec_" + "ab".repeat(32);
  const body = '{"webhook":{"event":"payment.created"}}';
  const header = createHmac("sha256", secret).update(body).digest("hex");
  assert.equal(isValidRebillSignature(body, header, secret), true);
  assert.equal(isValidRebillSignature(body, header, secret + "x"), false);
  assert.equal(isValidRebillSignature(body + " ", header, secret), false);
  assert.equal(isValidRebillSignature(body, "zz", secret), false);
});

test("only USD 29 payments for the Pro Fundador offer are accepted", () => {
  assert.equal(isProFundadorPayment({ amount: 29, currency: "USD", metadata: { offer: "pro_fundador" } }, "pln_1"), true);
  assert.equal(isProFundadorPayment({ amount: 79, currency: "USD" }, "pln_1"), false);
  assert.equal(isProFundadorPayment({ amount: 29, currency: "ARS" }, "pln_1"), false);
  assert.equal(isProFundadorPayment({ amount: 29, currency: "USD", planId: "pln_other" }, "pln_1"), false);
});

test("checkout redirects only go to Rebill hosted pages", () => {
  assert.equal(isAllowedRebillCheckoutUrl("https://pay.rebill.com/huevsite/pl_1"), true);
  assert.equal(isAllowedRebillCheckoutUrl("https://evil.test/pay"), false);
  assert.equal(isAllowedRebillCheckoutUrl("http://pay.rebill.com/huevsite/pl_1"), false);
});
