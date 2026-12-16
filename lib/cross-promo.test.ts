import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { HUEVSITE_PRODUCTS } from "./creator";
import {
  BUILDER_SIBLINGS,
  CROSS_PROMO_CAMPAIGN,
  CROSS_PROMO_MEDIUM,
  PRODUCT_SLUG,
  TARGETS,
  crossPromoHref,
  familyHref,
} from "./cross-promo";

const EM_DASH = "\u2014";

test("every cross link carries the family UTM set and nothing else", () => {
  const href = crossPromoHref("seoggestion", "project_url");
  const url = new URL(href);
  assert.equal(url.origin, TARGETS.seoggestion);
  assert.equal(url.pathname, "/");
  assert.equal(url.searchParams.get("utm_source"), PRODUCT_SLUG);
  assert.equal(url.searchParams.get("utm_medium"), CROSS_PROMO_MEDIUM);
  assert.equal(url.searchParams.get("utm_campaign"), CROSS_PROMO_CAMPAIGN);
  assert.equal(url.searchParams.get("utm_content"), "project_url");
  assert.equal(Array.from(url.searchParams.keys()).length, 4);
  assert.equal(href.includes(EM_DASH), false);
});

test("hub, directory and siblings keep the canonical hosts", () => {
  assert.equal(crossPromoHref("huevsite", "attribution"), "https://huevsite.com/?utm_source=huevsiteio&utm_medium=cross_promo&utm_campaign=huevsite_family&utm_content=attribution");
  assert.equal(crossPromoHref("productos", "footer"), "https://huevsite.com/productos?utm_source=huevsiteio&utm_medium=cross_promo&utm_campaign=huevsite_family&utm_content=footer");
  assert.equal(crossPromoHref("creatibro", "footer"), "https://creatibro.com/?utm_source=huevsiteio&utm_medium=cross_promo&utm_campaign=huevsite_family&utm_content=footer");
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
    en.footer.familyLabel,
    en.footer.familyByRest,
    en.dashboard.blockEditor.project.seoNudge,
    en.dashboard.blockEditor.project.seoNudgeCta,
    ...BUILDER_SIBLINGS.flatMap((sibling) => [sibling.blurb.es, sibling.blurb.en]),
  ].join("\n");
  assert.equal(promo.includes(EM_DASH), false);
  assert.equal(/\b(Descubrí|Potenciá|Optimizá|Discover|Unlock|Optimize)\b/.test(promo), false);
  assert.match(es.footer.familyBy + " " + es.footer.familyByName + es.footer.familyByRest, /Tomás/);
  assert.match(es.dashboard.blockEditor.project.seoNudge, /pegaste/);
  assert.equal(es.footer.familySeeAll, "Hay más");
  assert.equal(en.footer.familySeeAll, "There's more");
});

test("familyHref adds the same UTM set to any family URL", () => {
  const url = new URL(familyHref("https://launchy.huevsite.com", "creator_strip"));
  assert.equal(url.origin, "https://launchy.huevsite.com");
  assert.equal(url.searchParams.get("utm_source"), PRODUCT_SLUG);
  assert.equal(url.searchParams.get("utm_content"), "creator_strip");
  assert.equal(Array.from(url.searchParams.keys()).length, 4);
  assert.equal(familyHref(TARGETS.creatibro, "footer"), crossPromoHref("creatibro", "footer"));
});
