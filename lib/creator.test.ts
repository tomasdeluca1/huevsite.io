import assert from "node:assert/strict";
import test from "node:test";
import { AEO_FAQ } from "./aeo-faq";
import {
  HUEVSITE_PRODUCTS,
  ORG_SAME_AS,
  PERSON_ID,
  PERSON_SAME_AS,
  TOMAS_PROJECTS,
  entityGraphLd,
  homeSoftwareLd,
} from "./creator";

const EM_DASH = "\u2014";

test("the creator node uses the stable huevsite.com id", () => {
  const nodes = entityGraphLd("es")["@graph"] as Array<Record<string, any>>;
  const person = nodes.find((node) => node["@type"] === "Person");
  const org = nodes.find((node) => node.name === "huevsite.io");
  const website = nodes.find((node) => node["@type"] === "WebSite");
  assert.equal(person?.["@id"], "https://huevsite.com/#tomas-deluca");
  assert.equal(PERSON_ID, person?.["@id"]);
  assert.equal(org?.founder["@id"], PERSON_ID);
  assert.equal(website?.creator["@id"], PERSON_ID);
});

test("sameAs only lists profiles we kept, and never a rating or the dead company page", () => {
  const serialized = JSON.stringify(entityGraphLd("es"));
  assert.equal(serialized.includes("aggregateRating"), false);
  assert.equal(serialized.includes("reviewCount"), false);
  assert.equal(serialized.includes("linkedin.com/company"), false);
  assert.equal(serialized.includes(EM_DASH), false);
  assert.ok(PERSON_SAME_AS.includes("https://x.com/tomidelu_"));
  assert.ok(PERSON_SAME_AS.includes("https://github.com/tomasdeluca1"));
  assert.ok(ORG_SAME_AS.includes("https://x.com/huevsite_io"));
  assert.equal(PERSON_SAME_AS.some((url) => url.includes("/_tomidelu")), false);
});

test("product family uses the live production domains", () => {
  const urls = HUEVSITE_PRODUCTS.map((product) => product.url).sort();
  assert.deepEqual(urls, [
    "https://creatibro.com",
    "https://playpong.huevsite.com",
    "https://seoggestion.huevsite.com",
    "https://socialreps.app",
  ]);
  const blurbs = HUEVSITE_PRODUCTS.flatMap((product) => [product.blurb.es, product.blurb.en]);
  assert.equal(blurbs.some((blurb) => blurb.includes(EM_DASH)), false);
});

test("software schema names the creator and does not invent ratings", () => {
  const software = homeSoftwareLd("es", { price: 79, soldOut: false });
  assert.equal(software.creator["@id"], PERSON_ID);
  assert.equal(software.offers.find((offer) => offer.name === "Pro")?.price, "9");
  assert.equal(software.offers.find((offer) => offer.name === "Founder")?.price, "79");
  assert.equal(JSON.stringify(software).includes("aggregateRating"), false);
});

test("spanish and english FAQs answer who built it, without an em dash", () => {
  for (const locale of ["es", "en"] as const) {
    const blob = JSON.stringify(AEO_FAQ[locale]);
    assert.equal(blob.includes(EM_DASH), false);
    assert.equal(blob.includes("Tomás Deluca"), true);
    assert.equal(AEO_FAQ[locale].items.length >= 7, true);
  }
  assert.match(AEO_FAQ.es.items[1].a, /huevsite\.com/);
  assert.match(AEO_FAQ.es.items[2].a, /9 USD/);
  assert.match(AEO_FAQ.es.items[3].a, /Linktree/);
});

test("the creator strip lists every project, in the order of huevsite.com/productos", () => {
  assert.deepEqual(
    TOMAS_PROJECTS.map((project) => project.name),
    ["huevsite.io", "Play Pong", "Creatibro", "Launchy", "Social Reps", "Seoggestion", "Huevsite Studio"],
  );
  assert.deepEqual(
    TOMAS_PROJECTS.filter((project) => project.current).map((project) => project.name),
    ["huevsite.io"],
  );
  for (const project of TOMAS_PROJECTS) {
    assert.equal(new URL(project.url).protocol, "https:");
    assert.equal(project.blurb.es.includes(EM_DASH), false);
    assert.equal(project.blurb.en.includes(EM_DASH), false);
  }
  // The shared products keep the same live domain as the schema list.
  for (const product of HUEVSITE_PRODUCTS) {
    assert.equal(TOMAS_PROJECTS.find((project) => project.name === product.name)?.url, product.url);
  }
});
