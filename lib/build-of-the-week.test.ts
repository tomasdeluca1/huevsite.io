import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { NextIntlClientProvider } from "next-intl";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BuildWinnerCard } from "@/components/discovery/BuildWinnerCard";
import type { BuildWinnerItem } from "@/lib/build-winner-service";
import es from "@/messages/es.json";

const winner: BuildWinnerItem = {
  week: "2026-W52", launchId: "l1", title: "Nave", description: "Barcos", link: "https://nave.dev", faviconUrl: "",
  upvoteCount: 1, username: "ana", name: "Ana", image: null,
};

function renderWinner(build: BuildWinnerItem) {
  const html = renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: "es", timeZone: "UTC", messages: { feed: es.feed, discovery: es.discovery }, children: createElement(BuildWinnerCard, { build }),
  }));
  return new JSDOM(html).window.document;
}

test("the award card shows the winner with its laurel and is never labeled as a paid placement", () => {
  const document = renderWinner(winner);
  assert.equal(document.querySelector("h2")?.textContent, "Build of the Week");
  assert.equal(document.querySelector("h3")?.textContent, "Nave");
  assert.match(document.body.textContent!, /1 voto/);
  assert.ok(document.querySelector('img[src="/badge/laurel-dark.png"]'));
  assert.doesNotMatch(document.body.innerHTML, /sponsor|destacado/i);
  assert.match(document.querySelector('a[target="_blank"]')!.getAttribute("href")!, /^https:\/\/nave\.dev\/\?utm_source=huevsite\.io/);
  assert.ok(document.querySelector('a[href^="/ana?"]'));
});

test("the award card drops the product link when the link is not navigable", () => {
  assert.equal(renderWinner({ ...winner, link: "javascript:alert(1)" }).querySelector('a[target="_blank"]'), null);
});
