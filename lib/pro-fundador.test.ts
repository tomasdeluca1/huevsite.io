import assert from "node:assert/strict";
import test from "node:test";
import {
  isPersonalSummaryWindowOpen,
  isProFundadorOfferOpen,
  proFundadorCheckoutUrl,
  shouldIncludeProFundadorOffer,
} from "./pro-fundador";

test("Pro Fundador checkout stays open through 15 Feb 2027 ART and closes after", () => {
  assert.equal(isProFundadorOfferOpen(new Date("2027-02-15T23:00:00-03:00")), true);
  assert.equal(isProFundadorOfferOpen(new Date("2027-02-16T00:00:00-03:00")), false);
});

test("the personal summary window is 15 Jan through 15 Feb 2027 ART", () => {
  assert.equal(isPersonalSummaryWindowOpen(new Date("2027-01-14T23:00:00-03:00")), false);
  assert.equal(isPersonalSummaryWindowOpen(new Date("2027-01-15T00:00:00-03:00")), true);
  assert.equal(isPersonalSummaryWindowOpen(new Date("2027-02-15T23:00:00-03:00")), true);
  assert.equal(isPersonalSummaryWindowOpen(new Date("2027-02-16T00:00:00-03:00")), false);
});

test("the offer block only goes to non-Pro builders on the first send and the 5 Feb reminder", () => {
  assert.equal(shouldIncludeProFundadorOffer(new Date("2027-01-15T16:00:00Z"), false), true);
  assert.equal(shouldIncludeProFundadorOffer(new Date("2027-01-22T16:00:00Z"), false), false);
  assert.equal(shouldIncludeProFundadorOffer(new Date("2027-02-05T16:00:00Z"), false), true);
  assert.equal(shouldIncludeProFundadorOffer(new Date("2027-01-15T16:00:00Z"), true), false);
});

test("the private checkout URL carries the experiment UTMs and is not a public pricing path", () => {
  const url = new URL(proFundadorCheckoutUrl("https://huevsite.io"));
  assert.equal(url.pathname, "/api/checkout/pro-fundador");
  assert.equal(url.searchParams.get("utm_campaign"), "experimento_pro_fundador");
  assert.equal(url.pathname.includes("precios"), false);
});
