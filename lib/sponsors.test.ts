import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  SPONSORS,
  SPONSOR_BY_PLACEMENT,
  SPONSOR_PLACEMENTS,
  sponsoredHrefForPlacement,
  sponsorHref,
} from "./sponsors";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

test("every placement links to Seoggestion with the sponsor UTM set and its own utm_content", () => {
  for (const placement of SPONSOR_PLACEMENTS) {
    assert.equal(
      sponsoredHrefForPlacement(placement),
      "https://seoggestion.huevsite.com/?utm_source=huevsite.io&utm_medium=sponsor&utm_campaign=seoggestion&utm_content=" + placement,
    );
  }
  assert.equal(new Set(SPONSOR_PLACEMENTS).size, SPONSOR_PLACEMENTS.length);
});

test("a future external sponsor keeps its own URL params and gets the sponsor UTM set", () => {
  const href = sponsorHref(
    { id: "acme", name: "Acme", url: "https://acme.example/landing?ref=x", utmCampaign: "acme_q1", copy: SPONSORS.seoggestion.copy },
    "blog_index",
  );
  const url = new URL(href);
  assert.equal(url.searchParams.get("ref"), "x");
  assert.equal(url.searchParams.get("utm_source"), "huevsite.io");
  assert.equal(url.searchParams.get("utm_medium"), "sponsor");
  assert.equal(url.searchParams.get("utm_campaign"), "acme_q1");
  assert.equal(url.searchParams.get("utm_content"), "blog_index");
});

test("every placement points at a configured sponsor", () => {
  for (const placement of SPONSOR_PLACEMENTS) {
    assert.ok(SPONSORS[SPONSOR_BY_PLACEMENT[placement]]);
  }
});

test("sponsor copy has no ad label, no mention of Tomás and no em dash", () => {
  for (const sponsor of Object.values(SPONSORS)) {
    for (const locale of ["es", "en"] as const) {
      const copy = sponsor.copy[locale];
      const blob = Object.values(copy).join(" ");
      assert.equal(/\b(publicidad|patrocinad[oa]|sponsored|advertisement|ad)\b/i.test(blob), false, blob);
      assert.equal(/tom[aá]s|huevo|creador|founder|maker of/i.test(blob), false, blob);
      assert.equal(blob.includes("—"), false, blob);
      for (const value of Object.values(copy)) assert.ok(value.trim().length > 0);
    }
  }
});

test("the sponsored slot renders no ad label and opens in a new tab", () => {
  const slot = read("../components/sponsors/SponsoredSlot.tsx");
  assert.equal(/publicidad|patrocinad|sponsored"|Advertisement/i.test(slot), false);
  const link = read("../components/promo/CrossPromoLink.tsx");
  assert.match(link, /target="_blank"/);
  assert.match(link, /rel = "noopener noreferrer"/);
});

test("each placement is mounted once in its page", () => {
  const mounts: Record<string, string> = {
    landing_mid: "../components/landing/LandingPageClient.tsx",
    explore_feed: "../app/explore/page.tsx",
    blog_index: "../app/blog/page.tsx",
    blog_article: "../app/blog/[slug]/page.tsx",
    dashboard_footer: "../app/dashboard/page.tsx",
  };
  for (const placement of SPONSOR_PLACEMENTS) {
    const src = read(mounts[placement]);
    assert.equal(src.split('placement="' + placement + '"').length - 1, 1, placement);
  }
  assert.equal(read("../components/landing/LandingPageClient.tsx").includes("SeoggestionAd"), false);
});

test("dashboard profile shows only the grid: no Projects view switch", () => {
  const dash = read("../app/dashboard/page.tsx");
  assert.equal(dash.includes("profileView"), false);
  assert.equal(dash.includes("ProjectTracker"), false);
  assert.equal(dash.includes('(["grid", "projects"]'), false);
  // Legacy ?tab=projects links fall back to the profile grid.
  assert.match(dash, /if \(legacy === "projects"\) \{ setTab\("profile"\); return; \}/);
  // The desktop/mobile toggle stays: it edits the mobile order.
  assert.match(dash, /\(\["desktop", "mobile"\] as const\)/);
});
