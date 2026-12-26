import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import {
  SPONSORS,
  SPONSOR_BY_PLACEMENT,
  SPONSOR_PLACEMENTS,
  sponsorForPlacement,
  sponsoredHrefForPlacement,
  sponsorHref,
  type Sponsor,
} from "./sponsors";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

const ACME: Sponsor = {
  id: "acme",
  name: "Acme",
  url: "https://acme.example/landing?ref=x",
  utmCampaign: "acme_q1",
  copy: {
    es: { brand: "Acme", title: "Título", body: "Texto", cta: "Probar", note: "Gratis" },
    en: { brand: "Acme", title: "Title", body: "Body", cta: "Try it", note: "Free" },
  },
};

test("no placement has an active sponsor, so every slot resolves to nothing", () => {
  assert.deepEqual(Object.keys(SPONSORS), []);
  for (const placement of SPONSOR_PLACEMENTS) {
    assert.equal(sponsorForPlacement(placement), null);
    assert.equal(sponsoredHrefForPlacement(placement), null);
  }
  assert.equal(new Set(SPONSOR_PLACEMENTS).size, SPONSOR_PLACEMENTS.length);
});

// Empty renders are covered in dashboard-navigation.test.ts.
test("the landing drops the slot's section padding when it is not sold", () => {
  assert.match(read("../components/landing/LandingPageClient.tsx"), /\{sponsorForPlacement\("landing_mid"\) && \(/);
});

test("Seoggestion is gone from the code and the messages", () => {
  const files = ["app", "components", "lib", "messages"].flatMap((dir) =>
    (readdirSync(new URL("../" + dir, import.meta.url), { recursive: true }) as string[])
      .map((file) => dir + "/" + file)
      .filter((file) => statSync(new URL("../" + file, import.meta.url)).isFile()));
  const offenders = files
    .filter((file) => /\.(tsx?|json)$/.test(file) && !/\.test\.tsx?$/.test(file))
    .filter((file) => /seoggestion/i.test(read("../" + file)));
  assert.deepEqual(offenders, []);
});

test("a future external sponsor keeps its own URL params and gets the sponsor UTM set", () => {
  const href = sponsorHref(
    ACME,
    "blog_index",
  );
  const url = new URL(href);
  assert.equal(url.searchParams.get("ref"), "x");
  assert.equal(url.searchParams.get("utm_source"), "huevsite.io");
  assert.equal(url.searchParams.get("utm_medium"), "sponsor");
  assert.equal(url.searchParams.get("utm_campaign"), "acme_q1");
  assert.equal(url.searchParams.get("utm_content"), "blog_index");
});

test("every assigned placement points at a configured sponsor", () => {
  for (const id of Object.values(SPONSOR_BY_PLACEMENT)) {
    assert.ok(id && SPONSORS[id]);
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
});

test("dashboard profile shows only the grid: no Projects view switch", () => {
  const dash = read("../app/dashboard/page.tsx");
  assert.equal(dash.includes("profileView"), false);
  assert.equal(dash.includes("ProjectTracker"), false);
  assert.equal(dash.includes('(["grid", "projects"]'), false);
  // Legacy ?tab=projects links fall back to the profile grid.
  assert.match(dash, /if \(legacy === "projects"\) \{ setTab\("profile"\); return; \}/);
  // The mobile order editor stays, behind a secondary "Orden en celular" button.
  assert.match(dash, /page\.mobileOrderToggle/);
  assert.match(dash, /<MobileOrderList/);
  assert.match(dash, /<MobilePreviewFrame/);
  assert.match(dash, /<MobileTabBar/);
});
