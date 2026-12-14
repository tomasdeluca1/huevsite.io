import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { PricingTiers } from "@/components/landing/PricingTiers";
import messages from "@/messages/en.json";
import type { PricingUser } from "./pricing-user";

function renderPricing(user: PricingUser | null, showAlreadyProNotice = false) {
  return renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: "en",
    timeZone: "UTC",
    messages: { pricing: messages.pricing },
    children: createElement(PricingTiers, {
      user,
      founderOffer: { price: 79, remaining: 3, soldOut: false, checkoutUrl: null },
      yearlyAvailable: true,
      showAlreadyProNotice,
    }),
  }));
}

test("paid Pro accounts see their active plan instead of either recurring checkout", () => {
  const html = renderPricing({ id: "existing-pro", proCheckoutStatus: "subscribed", canClaimFreeTrial: false });
  assert.match(html, /You already have Pro/);
  assert.doesNotMatch(html, /Monthly Pro|Yearly Pro|\/api\/checkout\/yearly|checkout\/buy/);
});

test("eligible accounts and guests can choose either interval", () => {
  for (const user of [{ id: "free-builder", proCheckoutStatus: "eligible" as const, canClaimFreeTrial: true }, null]) {
    const html = renderPricing(user);
    assert.match(html, /Monthly Pro/);
    assert.match(html, /Yearly Pro/);
    assert.match(html, /Try Pro free for 7 days/);
  }
});

test("recurring checkout is hidden if the current plan could not be checked", () => {
  const html = renderPricing({ id: "unverified-plan", proCheckoutStatus: "unavailable", canClaimFreeTrial: false });
  assert.match(html, /Reload to retry/);
  assert.doesNotMatch(html, /Monthly Pro|Yearly Pro/);
});

test("pricing explains why an existing subscriber was returned from yearly checkout", () => {
  const html = renderPricing({ id: "existing-pro", proCheckoutStatus: "subscribed", canClaimFreeTrial: false }, true);
  assert.match(html, /role="status"/);
  assert.match(html, /We didn’t start a new subscription/);
});

test("referral Pro can choose either paid interval but is not offered a trial", () => {
  const html = renderPricing({ id: "referral-pro", proCheckoutStatus: "eligible", canClaimFreeTrial: false });
  assert.doesNotMatch(html, /Try Pro free|No card or automatic charge/);
  assert.match(html, /Monthly Pro/);
  assert.match(html, /Yearly Pro/);
});
