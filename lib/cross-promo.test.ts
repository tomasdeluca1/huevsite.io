import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HUEVSITE_PRODUCTS } from "./creator";
import {
  BUILDER_SIBLINGS,
  REFERRAL_UTM_CAMPAIGN,
  REFERRAL_UTM_MEDIUM,
  REFERRAL_UTM_SOURCE,
  SEOGGESTION_AD_HREF,
  TARGETS,
  crossPromoHref,
  familyHref,
  referralHref,
} from "./cross-promo";

const EM_DASH = "—";
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("every cross link carries the referral UTM set and nothing else", () => {
  const href = crossPromoHref("seoggestion");
  const url = new URL(href);
  assert.equal(url.origin, TARGETS.seoggestion);
  assert.equal(url.pathname, "/");
  assert.equal(url.searchParams.get("utm_source"), REFERRAL_UTM_SOURCE);
  assert.equal(url.searchParams.get("utm_medium"), REFERRAL_UTM_MEDIUM);
  assert.equal(url.searchParams.get("utm_campaign"), REFERRAL_UTM_CAMPAIGN);
  assert.equal(Array.from(url.searchParams.keys()).length, 3);
  assert.equal(href.includes(EM_DASH), false);
});

test("hub, directory and siblings keep the canonical hosts", () => {
  assert.equal(crossPromoHref("huevsite"), "https://huevsite.com/?utm_source=huevsite.io&utm_medium=referral&utm_campaign=crosspromo");
  assert.equal(crossPromoHref("productos"), "https://huevsite.com/productos?utm_source=huevsite.io&utm_medium=referral&utm_campaign=crosspromo");
  assert.equal(crossPromoHref("creatibro"), "https://creatibro.com/?utm_source=huevsite.io&utm_medium=referral&utm_campaign=crosspromo");
  assert.equal(TARGETS.seoggestion, "https://seoggestion.huevsite.com");
});

test("the footer only recommends the builders cluster", () => {
  const names = BUILDER_SIBLINGS.map((sibling) => sibling.name);
  assert.deepEqual(names, ["Seoggestion", "Creatibro"]);
  const blob = JSON.stringify(BUILDER_SIBLINGS);
  assert.equal(blob.includes("playpong"), false);
  assert.equal(blob.includes("socialreps"), false);
  assert.equal(blob.includes(EM_DASH), false);
  for (const sibling of BUILDER_SIBLINGS) {
    const canonical = HUEVSITE_PRODUCTS.find((product) => product.name === sibling.name);
    assert.equal(TARGETS[sibling.target], canonical?.url);
  }
});

test("visible promo copy in both locales has no em dash", () => {
  const es = JSON.parse(readFileSync(new URL("../messages/es.json", import.meta.url), "utf8"));
  const en = JSON.parse(readFileSync(new URL("../messages/en.json", import.meta.url), "utf8"));
  const keys = ["familyLabel", "familyBy", "familyByName", "familyByRest", "familySeeAll"] as const;
  for (const key of keys) {
    assert.equal(typeof es.footer[key], "string");
    assert.equal(typeof en.footer[key], "string");
    assert.equal(es.footer[key].includes(EM_DASH), false);
    assert.equal(en.footer[key].includes(EM_DASH), false);
  }
  const promo = [
    es.footer.familyLabel,
    es.footer.familyBy,
    es.footer.familyByRest,
    es.footer.familySeeAll,
    es.dashboard.blockEditor.project.seoNudge,
    es.dashboard.blockEditor.project.seoNudgeCta,
    es.landing.seoggestionAdLabel,
    es.landing.seoggestionAdTitle,
    es.landing.seoggestionAdBody,
    es.landing.seoggestionAdCta,
    en.footer.familyLabel,
    en.footer.familyByRest,
    en.dashboard.blockEditor.project.seoNudge,
    en.dashboard.blockEditor.project.seoNudgeCta,
    en.landing.seoggestionAdLabel,
    en.landing.seoggestionAdTitle,
    en.landing.seoggestionAdBody,
    en.landing.seoggestionAdCta,
    ...BUILDER_SIBLINGS.flatMap((sibling) => [sibling.blurb.es, sibling.blurb.en]),
  ].join("\n");
  assert.equal(promo.includes(EM_DASH), false);
  assert.equal(/\b(Descubrí|Potenciá|Optimizá|Discover|Unlock|Optimize)\b/.test(promo), false);
  assert.match(es.footer.familyBy + " " + es.footer.familyByName + es.footer.familyByRest, /Tomás/);
  assert.match(es.dashboard.blockEditor.project.seoNudge, /pegaste/);
  assert.equal(es.footer.familySeeAll, "Hay más");
  assert.equal(en.footer.familySeeAll, "There's more");
});

test("referralHref adds the same UTM set to any family URL", () => {
  const url = new URL(familyHref("https://launchy.huevsite.com"));
  assert.equal(url.origin, "https://launchy.huevsite.com");
  assert.equal(url.searchParams.get("utm_source"), REFERRAL_UTM_SOURCE);
  assert.equal(url.searchParams.get("utm_medium"), REFERRAL_UTM_MEDIUM);
  assert.equal(url.searchParams.get("utm_campaign"), REFERRAL_UTM_CAMPAIGN);
  assert.equal(Array.from(url.searchParams.keys()).length, 3);
  assert.equal(familyHref(TARGETS.creatibro), crossPromoHref("creatibro"));
});

test("referralHref does not duplicate utm_* params already present", () => {
  const href = referralHref("https://creatibro.com/?utm_source=huevsite.io&utm_medium=referral&utm_campaign=crosspromo");
  const url = new URL(href);
  assert.equal(Array.from(url.searchParams.keys()).length, 3);
  assert.equal(url.searchParams.get("utm_source"), REFERRAL_UTM_SOURCE);
});

test("referralHref overwrites a stale utm set instead of appending a second one", () => {
  const href = referralHref("https://creatibro.com/?utm_source=old&utm_medium=cross_promo&utm_campaign=huevsite_family&utm_content=footer");
  const url = new URL(href);
  assert.equal(url.searchParams.get("utm_source"), REFERRAL_UTM_SOURCE);
  assert.equal(url.searchParams.get("utm_medium"), REFERRAL_UTM_MEDIUM);
  assert.equal(url.searchParams.get("utm_campaign"), REFERRAL_UTM_CAMPAIGN);
  // utm_content isn't part of the new set, but an old value lying around
  // shouldn't be stripped either: referralHref only ever touches the three
  // params it owns.
  assert.equal(url.searchParams.get("utm_content"), "footer");
});

test("referralHref keeps non-utm query params untouched", () => {
  const href = referralHref("https://creatibro.com/path?ref=newsletter&utm_source=x");
  const url = new URL(href);
  assert.equal(url.pathname, "/path");
  assert.equal(url.searchParams.get("ref"), "newsletter");
  assert.equal(url.searchParams.get("utm_source"), REFERRAL_UTM_SOURCE);
});

test("the Seoggestion ad href is exactly the agreed link", () => {
  assert.equal(
    SEOGGESTION_AD_HREF,
    "https://seoggestion.huevsite.com/?utm_source=huevsite.io&utm_medium=ad&utm_campaign=seoggestion_crosspromo",
  );
});

/**
 * Every outbound <a>/Link to a product of Tomás must either go through
 * referralHref/familyHref/crossPromoHref (so it isn't a literal string this
 * scan can see) or be the Seoggestion ad link, which uses utm_medium=ad on
 * purpose. mailto: links and JSON-LD/metadata files are out of scope.
 */
test("no hardcoded href to a product of Tomás is missing the referral UTM set", () => {
  const productHostPattern = /^https:\/\/(huevsite\.com|huevsite\.studio|[a-z0-9-]+\.huevsite\.com|creatibro\.com|socialreps\.app)/;
  const hrefPattern = /href\s*=\s*"(https:\/\/[^"]+)"/g;
  const requiredParams = [
    `utm_source=${REFERRAL_UTM_SOURCE}`,
    `utm_medium=${REFERRAL_UTM_MEDIUM}`,
    `utm_campaign=${REFERRAL_UTM_CAMPAIGN}`,
  ];

  function collectSourceFiles(dir: string): string[] {
    const entries = readdirSync(dir, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      if (entry.name === "emails" && dir.endsWith(`${path.sep}components`)) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...collectSourceFiles(fullPath));
      } else if (/\.(tsx|ts)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) {
        files.push(fullPath);
      }
    }
    return files;
  }

  const files = [
    ...collectSourceFiles(path.join(REPO_ROOT, "app")),
    ...collectSourceFiles(path.join(REPO_ROOT, "components")),
  ];

  const offenders: string[] = [];
  for (const file of files) {
    const content = readFileSync(file, "utf8");
    let match: RegExpExecArray | null;
    while ((match = hrefPattern.exec(content))) {
      const href = match[1];
      if (!productHostPattern.test(href)) continue;
      if (href === SEOGGESTION_AD_HREF) continue;
      const missing = requiredParams.filter((param) => !href.includes(param));
      if (missing.length > 0) {
        offenders.push(`${path.relative(REPO_ROOT, file)}: ${href}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});
