import assert from "node:assert/strict";
import { test } from "node:test";
import { buildOfTheWeekHref, buildersHuntHref, profileLinkHref, profileProjectHref, withOutboundUtm } from "./outbound-utm";

const UTM = { medium: "referral", campaign: "test", content: "slot" };
const SET = "utm_source=huevsite.io&utm_medium=referral&utm_campaign=test&utm_content=slot";
const tag = (value: unknown) => withOutboundUtm(value, UTM);

test("an external link gets the full UTM set", () => {
  assert.equal(tag("https://acme.dev"), `https://acme.dev/?${SET}`);
  assert.equal(tag("http://acme.dev/a/b"), `http://acme.dev/a/b?${SET}`);
  assert.equal(tag("  https://acme.dev/x  "), `https://acme.dev/x?${SET}`);
});

test("existing query params and the hash survive untouched", () => {
  assert.equal(tag("https://acme.dev/p?ref=x&tags=a,b&q=a%20b"), `https://acme.dev/p?ref=x&tags=a,b&q=a%20b&${SET}`);
  assert.equal(tag("https://acme.dev/p?ref=x#/ruta?tab=1"), `https://acme.dev/p?ref=x&${SET}#/ruta?tab=1`);
  assert.equal(tag("https://acme.dev/#precios"), `https://acme.dev/?${SET}#precios`);
  assert.equal(tag("https://acme.dev/p?flag&empty="), `https://acme.dev/p?flag&empty=&${SET}`);
});

test("utm params the destination already has are neither duplicated nor replaced", () => {
  const url = new URL(tag("https://acme.dev/?utm_source=newsletter&utm_campaign=q4"));
  assert.deepEqual(url.searchParams.getAll("utm_source"), ["newsletter"]);
  assert.deepEqual(url.searchParams.getAll("utm_campaign"), ["q4"]);
  assert.deepEqual(url.searchParams.getAll("utm_medium"), ["referral"]);
});

test("tagging twice is the same as tagging once", () => {
  assert.equal(tag(tag("https://acme.dev/p?a=1#x")), tag("https://acme.dev/p?a=1#x"));
});

test("force replaces a stale set without duplicating it", () => {
  const url = new URL(withOutboundUtm("https://acme.dev/?utm_source=old&keep=1", UTM, { force: true }));
  assert.deepEqual(url.searchParams.getAll("utm_source"), ["huevsite.io"]);
  assert.equal(url.searchParams.get("keep"), "1");
});

test("links that are not external websites are left alone", () => {
  for (const href of ["/feed", "/feed?launch=1#x", "#ancla", "?tab=1", "mailto:a@b.dev", "tel:+5491100000000"]) {
    assert.equal(tag(href), href);
  }
});

test("our own site is never tagged as its own referrer", () => {
  assert.equal(tag("https://huevsite.io/ada"), "https://huevsite.io/ada");
  assert.equal(tag("https://www.huevsite.io/ada?x=1"), "https://www.huevsite.io/ada?x=1");
  assert.ok(tag("https://nothuevsite.io/").includes("utm_source"));
});

test("script urls and empty values fall back", () => {
  for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,x", "", null, undefined, 42]) {
    assert.equal(tag(bad), "#");
    assert.equal(withOutboundUtm(bad, UTM, { fallback: "" }), "");
  }
});

test("each surface reports its own campaign and content", () => {
  const read = (href: string) => {
    const params = new URL(href).searchParams;
    return [params.get("utm_source"), params.get("utm_medium"), params.get("utm_campaign"), params.get("utm_content")];
  };
  const url = "https://acme.dev";
  assert.deepEqual(read(buildOfTheWeekHref(url)), ["huevsite.io", "referral", "build_of_the_week", "feed_featured"]);
  assert.deepEqual(read(buildersHuntHref(url)), ["huevsite.io", "referral", "builders_hunt", "feed_launch_card"]);
  assert.deepEqual(read(profileProjectHref(url, "project_card")), ["huevsite.io", "referral", "profile_project", "project_card"]);
  assert.deepEqual(read(profileLinkHref(url, "website")), ["huevsite.io", "referral", "profile_link", "website"]);
});
