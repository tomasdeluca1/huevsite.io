import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { AEO_FAQ } from "./aeo-faq";
import { HUEVSITE_PRODUCTS, TOMAS_PROJECTS } from "./creator";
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

/** The only files that may name Seoggestion: it's one of Tomás's products, not a sponsor. */
const PRODUCT_FILES = ["lib/aeo-faq.ts", "lib/creator.ts"];

const SPONSOR_FREE = [
  "lib/sponsors.ts",
  "lib/cross-promo.ts",
  "components/sponsors/",
  "components/dashboard/",
  "components/promo/",
  "components/seo/HuevsiteFamily.tsx",
  "app/dashboard/",
  "app/feed/",
  "app/explore/",
  "messages/",
];

const mentions = (text: string) => text.match(/seoggestion/gi)?.length ?? 0;

test("Seoggestion only appears as a product, never as a sponsor", () => {
  const files = ["app", "components", "lib", "messages"].flatMap((dir) =>
    (readdirSync(new URL("../" + dir, import.meta.url), { recursive: true }) as string[])
      .map((file) => dir + "/" + file)
      .filter((file) => statSync(new URL("../" + file, import.meta.url)).isFile()))
    .filter((file) => /\.(tsx?|json)$/.test(file) && !/\.test\.tsx?$/.test(file));
  const named = files.filter((file) => mentions(file + read("../" + file)) > 0).sort();
  assert.deepEqual(named, PRODUCT_FILES);

  // If one of these paths is renamed, the list has to follow it.
  for (const path of SPONSOR_FREE) {
    const scanned = files.filter((file) => file.startsWith(path));
    assert.ok(scanned.length > 0, path);
    assert.deepEqual(scanned.filter((file) => named.includes(file)), [], path);
  }
});

test("the allowed Seoggestion mentions are product entries and the products FAQ, nothing else", () => {
  const products = [...HUEVSITE_PRODUCTS, ...TOMAS_PROJECTS].filter((product) => product.name === "Seoggestion");
  assert.equal(products.length, 2);
  // Clean product URL: no sponsor UTMs baked in.
  for (const product of products) assert.equal(product.url, "https://seoggestion.huevsite.com");
  assert.equal(mentions(read("./creator.ts")), mentions(JSON.stringify(products)));

  const answers = [
    AEO_FAQ.es.items.find((item) => item.q === "¿Qué otros productos hace Tomás Deluca?"),
    AEO_FAQ.en.items.find((item) => item.q === "What else has Tomás Deluca built?"),
  ].map((item) => item?.a ?? "");
  for (const answer of answers) {
    assert.ok(mentions(answer) > 0);
    assert.equal(/utm_|sponsor|patrocin|publicidad/i.test(answer), false, answer);
  }
  assert.equal(mentions(read("./aeo-faq.ts")), mentions(answers.join(" ")));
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
  // The mobile order editor stays, behind the "Orden en celular" view, and renders the
  // real board live: no iframe of the saved profile next to it.
  assert.match(dash, /page\.mobileOrderToggle/);
  assert.match(dash, /<MobileBoardEditor/);
  assert.equal(dash.includes("<MobilePreviewFrame"), false);
  assert.match(dash, /<MobileTabBar/);
});
