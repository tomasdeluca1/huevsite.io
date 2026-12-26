import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { DashboardHome } from "@/components/dashboard/shell/DashboardHome";
import { DashboardSponsor } from "@/components/dashboard/shell/DashboardSponsor";
import { SponsoredSlot } from "@/components/sponsors/SponsoredSlot";
import { SPONSOR_PLACEMENTS } from "@/lib/sponsors";
import type { ProfileData } from "@/lib/profile-types";
import messages from "@/messages/en.json";

test("dashboard home leaves no sponsor gap and profile completion cannot consume trial analytics", () => {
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
    locale: "en", timeZone: "UTC", messages: { dashboard: { shell: messages.dashboard.shell, submitBuild: messages.dashboard.submitBuild }, discovery: messages.discovery },
    children: createElement(AppRouterContext.Provider, {
      value: router,
      children: createElement(DashboardHome, {
        profile, pulse: null, visibleBlockCount: 0,
        onEdit: noop, onAddBlock: noop, onEditProfile: noop, onShare: noop,
        onUpgrade: noop, onScoreInfo: noop, onOpenStats: noop, onSubmitBuild: noop,
      }),
    }),
  }));
  const dom = new JSDOM(html);
  try {
    const document = dom.window.document;
    assert.equal(document.querySelector("aside"), null);
    assert.equal(html.includes("280px"), false, "No sponsor, no second column");
    const completion = Array.from(document.querySelectorAll("span")).find((span) => span.textContent === "Complete");
    assert.ok(completion);
    assert.equal(completion.closest("button, a, [role=button]"), null);
    assert.ok(Array.from(document.querySelectorAll("button")).some((button) => button.textContent?.includes("Views · 7 days")), "Explicit analytics entry remains available");
    assert.ok(Array.from(document.querySelectorAll("button")).some((button) => button.textContent === "Submit build"), "Submitting a build starts from Inicio");
  } finally {
    dom.window.close();
  }
});

function render(child: ReturnType<typeof createElement>) {
  return renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: "en", timeZone: "UTC", messages: { dashboard: { shell: messages.dashboard.shell } }, children: child,
  }));
}

test("a paid weekly sponsor shows on the dashboard with the booking link; none renders nothing", () => {
  const sponsor = {
    company_name: "Acme",
    website_url: "https://acme.example/",
    logo_url: "https://acme.example/logo.png",
    tagline: "Build something.",
  };
  const html = render(createElement(DashboardSponsor, { sponsor }));
  assert.match(html, /Acme/);
  assert.match(html, /href="\/feed\/sponsor"/);
  assert.equal(render(createElement(DashboardSponsor, { sponsor: null })), "");
});

test("an unsold sponsored slot renders nothing in every placement", () => {
  for (const placement of SPONSOR_PLACEMENTS) {
    assert.equal(render(createElement(SponsoredSlot, { placement, className: "mt-16" })), "");
  }
});
