import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { PricingTiers } from "@/components/landing/PricingTiers";
import messages from "@/messages/en.json";
import type { CheckoutAttribution } from "./checkout-attribution";
import type { PricingUser } from "./pricing-user";

function renderPricing(user: PricingUser | null, showAlreadyProNotice = false, attribution: CheckoutAttribution = { utm_source: "launch" }) {
  return renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: "en",
    timeZone: "UTC",
    messages: { pricing: messages.pricing },
    children: createElement(PricingTiers, {
      user,
      ab: "outcome",
      attribution,
      founderOffer: { price: 79, remaining: 3, soldOut: false, checkoutUrl: null },
      yearlyAvailable: true,
      showAlreadyProNotice,
    }),
  }));
}

test("paid Pro accounts see their active plan instead of either recurring checkout", () => {
  const html = renderPricing({ proCheckoutStatus: "subscribed", canClaimFreeTrial: false });
  assert.match(html, /You already have Pro/);
  assert.doesNotMatch(html, /Monthly Pro|Yearly Pro|\/api\/checkout\/yearly|checkout\/buy/);
});

test("eligible accounts and guests can choose either interval", () => {
  for (const user of [{ proCheckoutStatus: "eligible" as const, canClaimFreeTrial: true }, null]) {
    const html = renderPricing(user);
    assert.match(html, /Monthly Pro/);
    assert.match(html, /Yearly Pro/);
    assert.match(html, /Try Pro free for 7 days/);
  }
});

test("recurring checkout is hidden if the current plan could not be checked", () => {
  const html = renderPricing({ proCheckoutStatus: "unavailable", canClaimFreeTrial: false });
  assert.match(html, /Reload to retry/);
  assert.doesNotMatch(html, /Monthly Pro|Yearly Pro/);
});

test("pricing offers only monthly checkout when Lemon cannot verify the subscription", () => {
  const html = renderPricing({ proCheckoutStatus: "subscription-unverified", canClaimFreeTrial: false });
  assert.match(html, /href="\/api\/checkout\?utm_source=launch&amp;plan=pro&amp;ab=outcome"/);
  assert.match(html, /Monthly Pro/);
  assert.doesNotMatch(html, /Yearly Pro|\/api\/checkout\/yearly/);
});

test("pricing explains why an existing subscriber was returned from yearly checkout", () => {
  const html = renderPricing({ proCheckoutStatus: "subscribed", canClaimFreeTrial: false }, true);
  assert.match(html, /role="status"/);
  assert.match(html, /We didn’t start a new subscription/);
});

test("referral Pro can choose either paid interval but is not offered a trial", () => {
  const html = renderPricing({ proCheckoutStatus: "eligible", canClaimFreeTrial: false });
  assert.doesNotMatch(html, /Try Pro free|No card or automatic charge/);
  assert.match(html, /Monthly Pro/);
  assert.match(html, /Yearly Pro/);
});

test("pricing sends both paid intervals through server routes with attribution and the hero variant", () => {
  const html = renderPricing({ proCheckoutStatus: "eligible", canClaimFreeTrial: true });
  assert.match(html, /href="\/api\/checkout\?utm_source=launch&amp;plan=pro&amp;ab=outcome"/);
  assert.match(html, /href="\/api\/checkout\/yearly\?utm_source=launch&amp;ab=outcome"/);
  assert.doesNotMatch(html, /lemonsqueezy\.com/);
});

test("yearly checkout login falls back to an internal route when campaign data is too long", () => {
  const guest = renderPricing(null, false, { utm_source: "界".repeat(200), ref: "界".repeat(200) });
  assert.match(guest, /href="\/login\?next=%2Fapi%2Fcheckout%2Fyearly%3Fab%3Doutcome"/);
});
