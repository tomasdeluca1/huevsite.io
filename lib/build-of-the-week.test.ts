import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { NextIntlClientProvider } from "next-intl";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BuildOfTheWeek } from "@/components/discovery/BuildOfTheWeek";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

function renderSpotlight(enabled: boolean, locale: "en" | "es") {
  return renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale,
    timeZone: "UTC",
    messages: { feed: (locale === "en" ? en : es).feed, shared: (locale === "en" ? en : es).shared },
    children: createElement(BuildOfTheWeek, { enabled }),
  }));
}

test("Build of the Week does not render when disabled", () => {
  assert.equal(renderSpotlight(false, "en"), "");
});

for (const { locale, visit, sponsor, rule } of [
  { locale: "en", visit: "Try Anti Web Slop", sponsor: "Sponsor Builders Hunt", rule: /1 product per builder per week/ },
  { locale: "es", visit: "Probá Anti Web Slop", sponsor: "Sponsoreá Builders Hunt", rule: /1 producto por builder por semana/ },
] as const) {
  test(`Build of the Week displays the product and separate sponsor CTA in ${locale}`, () => {
    const { document } = new JSDOM(renderSpotlight(true, locale)).window;
    assert.equal(document.querySelector("h2")?.textContent, "Anti Web Slop");
    assert.match(document.querySelector("section")?.textContent ?? "", /Build of the Week/);
    assert.ok(document.querySelector('img[src="/badge/laurel-dark.png"]'));
    assert.ok(document.querySelector(`img[src="/build-of-the-week/anti-web-slop-${locale}.webp"]`));
    const product = document.querySelector('a[href^="https://antiwebslop.com/"]');
    assert.equal(product?.textContent?.trim(), visit);
    assert.equal(product?.getAttribute("rel"), "noopener noreferrer");
    assert.equal(
      product?.getAttribute("href"),
      "https://antiwebslop.com/?utm_source=huevsite.io&utm_medium=referral&utm_campaign=build_of_the_week&utm_content=feed_featured",
    );
    assert.match(document.querySelector("section")?.textContent ?? "", rule);
    assert.equal(document.querySelector('a[href="/feed/sponsor"]')?.textContent?.trim(), sponsor);
  });
}
