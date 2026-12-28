import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { NextIntlClientProvider } from "next-intl";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BuildOfTheWeek } from "@/components/discovery/BuildOfTheWeek";
import { BuildWinnerCard } from "@/components/discovery/BuildWinnerCard";
import type { BuildWinnerItem } from "@/lib/build-winner-service";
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

test("the Builders Hunt sponsor slot does not render when disabled", () => {
  assert.equal(renderSpotlight(false, "en"), "");
});

for (const { locale, visit, sponsor, label } of [
  { locale: "en", visit: "Try Anti Web Slop", sponsor: "Sponsor Builders Hunt", label: /Featured sponsor/ },
  { locale: "es", visit: "Probá Anti Web Slop", sponsor: "Sponsoreá Builders Hunt", label: /Sponsor destacado/ },
] as const) {
  test(`the sponsor slot is labeled as a sponsor and never as the award in ${locale}`, () => {
    const { document } = new JSDOM(renderSpotlight(true, locale)).window;
    assert.equal(document.querySelector("h2")?.textContent, "Anti Web Slop");
    assert.match(document.querySelector("section")?.textContent ?? "", label);
    assert.doesNotMatch(document.querySelector("section")?.outerHTML ?? "", />[^<]*(Build|Builder) of the Week/);
    assert.equal(document.querySelector('img[src="/badge/laurel-dark.png"]'), null, "The laurel belongs to the award");
    assert.ok(document.querySelector(`img[src="/build-of-the-week/anti-web-slop-${locale}.webp"]`));
    const product = document.querySelector('a[href^="https://antiwebslop.com/"]');
    assert.equal(product?.textContent?.trim(), visit);
    assert.equal(product?.getAttribute("rel"), "sponsored noopener noreferrer");
    assert.equal(
      product?.getAttribute("href"),
      "https://antiwebslop.com/?utm_source=huevsite.io&utm_medium=referral&utm_campaign=build_of_the_week&utm_content=feed_featured",
    );
    assert.equal(document.querySelector('a[href="/feed/sponsor"]')?.textContent?.trim(), sponsor);
  });
}

const winner: BuildWinnerItem = {
  week: "2026-W52", launchId: "l1", title: "Nave", description: "Barcos", link: "https://nave.dev", faviconUrl: "",
  upvoteCount: 1, username: "ana", name: "Ana", image: null,
};

function renderWinner(build: BuildWinnerItem) {
  const html = renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: "es", timeZone: "UTC", messages: { feed: es.feed }, children: createElement(BuildWinnerCard, { build }),
  }));
  return new JSDOM(html).window.document;
}

test("the award card shows the winner with its laurel and is never labeled as a sponsor", () => {
  const document = renderWinner(winner);
  assert.equal(document.querySelector("h2")?.textContent, "Nave");
  assert.match(document.body.textContent!, /Build of the Week/);
  assert.match(document.body.textContent!, /1 voto/);
  assert.ok(document.querySelector('img[src="/badge/laurel-dark.png"]'));
  assert.doesNotMatch(document.body.innerHTML, /sponsor/i);
  assert.match(document.querySelector('a[target="_blank"]')!.getAttribute("href")!, /^https:\/\/nave\.dev\/\?utm_source=huevsite\.io/);
  assert.ok(document.querySelector('a[href^="/ana?"]'));
});

test("the award card drops the product button when the link is not navigable", () => {
  assert.equal(renderWinner({ ...winner, link: "javascript:alert(1)" }).querySelector('a[target="_blank"]'), null);
});
