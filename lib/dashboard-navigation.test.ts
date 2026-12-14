import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { DashboardHome } from "@/components/dashboard/shell/DashboardHome";
import type { ProfileData } from "@/lib/profile-types";
import messages from "@/messages/en.json";

test("dashboard sponsor opens the booking page and profile completion cannot consume trial analytics", () => {
  const profile = {
    id: "synthetic-builder",
    username: "synthetic-builder",
    displayName: "Builder",
    accentColor: "#C8FF00",
    blocks: [],
    subSites: [],
    freeTrial: { eligible: false, active: false, claimed: true, canUseLastInsightsView: true },
  } as unknown as ProfileData;
  const noop = () => {};
  const router = { push: noop, replace: noop, back: noop, forward: noop, refresh: noop, prefetch: async () => {} };
  const html = renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: "en", timeZone: "UTC", messages: { dashboard: { shell: messages.dashboard.shell }, discovery: messages.discovery },
    children: createElement(AppRouterContext.Provider, {
      value: router,
      children: createElement(DashboardHome, {
        profile, pulse: null, visibleBlockCount: 0,
        onEdit: noop, onAddBlock: noop, onEditProfile: noop, onShare: noop,
        onUpgrade: noop, onScoreInfo: noop, onOpenStats: noop,
      }),
    }),
  }));
  const dom = new JSDOM(html);
  try {
    const document = dom.window.document;
    const sponsor = Array.from(document.querySelectorAll("a")).find((link) => link.textContent?.includes("Become a sponsor"));
    assert.equal(sponsor?.getAttribute("href"), "/feed/sponsor");
    const completion = Array.from(document.querySelectorAll("span")).find((span) => span.textContent === "Complete");
    assert.ok(completion);
    assert.equal(completion.closest("button, a, [role=button]"), null);
    assert.ok(Array.from(document.querySelectorAll("button")).some((button) => button.textContent?.includes("Views · 7 days")), "Explicit analytics entry remains available");
  } finally {
    dom.window.close();
  }
});
