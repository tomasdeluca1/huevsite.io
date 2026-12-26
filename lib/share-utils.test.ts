import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import { buildOfTheWeekShareUrl, cleanShareUrl, launchShareUrl, nativeShare, profileShareUrl, xIntentUrl } from "./share-utils";

test("shared links lose tracking and navigation context but keep what identifies them", () => {
  assert.equal(cleanShareUrl("https://huevsite.io/ada?from=feed&return_to=/feed&utm_source=x&fbclid=1"), "https://huevsite.io/ada");
  assert.equal(cleanShareUrl("https://huevsite.io/feed?launch=1&utm_campaign=y#a"), "https://huevsite.io/feed?launch=1#a");
  assert.equal(cleanShareUrl("https://ada.dev/?utm_source=x"), "https://ada.dev");
  assert.equal(cleanShareUrl("no es una url"), "no es una url");
});

test("canonical share urls carry no utm", () => {
  for (const url of [profileShareUrl("ada"), launchShareUrl("id"), buildOfTheWeekShareUrl()]) {
    assert.equal(url, cleanShareUrl(url));
    assert.equal(url.includes("utm_"), false);
  }
});

test("the X intent sends the copy and the clean link separately", () => {
  const url = new URL(xIntentUrl({ text: "Mirá Ship & votá #1", url: launchShareUrl("id") }));
  assert.equal(url.origin + url.pathname, "https://x.com/intent/tweet");
  assert.equal(url.searchParams.get("text"), "Mirá Ship & votá #1");
  assert.equal(url.searchParams.get("url"), launchShareUrl("id"));
});

function withNavigator(t: TestContext, value: unknown) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { configurable: true, value });
  t.after(() => { if (previous) Object.defineProperty(globalThis, "navigator", previous); });
}

test("closing the native sheet is not a failure, so nothing gets copied behind the user's back", async (t) => {
  withNavigator(t, { share: async () => { throw Object.assign(new Error(), { name: "AbortError" }); } });
  assert.equal(await nativeShare({ url: "https://x.dev", text: "" }), "cancelled");
});

test("a broken or missing native sheet reports failed so the caller falls back to copy", async (t) => {
  withNavigator(t, { share: async () => { throw new Error("NotAllowed"); } });
  assert.equal(await nativeShare({ url: "https://x.dev", text: "" }), "failed");
  withNavigator(t, {});
  assert.equal(await nativeShare({ url: "https://x.dev", text: "" }), "failed");
});

test("the prefilled share copy has no em dash and no embedded url", () => {
  for (const messages of [es, en]) {
    const copy = [
      messages.feed.shareLaunchText,
      messages.feed.buildOfTheWeekShareText,
      messages.discovery.railShareText,
      messages.dashboard.projects.launchedShareText,
      messages.shared.share.shareMessage,
      messages.onboarding.doneTweetText,
      ...messages.dashboard.shareModal.tweetTemplates,
    ];
    for (const text of copy) {
      assert.equal(text.includes("—"), false, text);
      assert.equal(/https?:|huevsite\.io\//.test(text), false, text);
    }
  }
});
