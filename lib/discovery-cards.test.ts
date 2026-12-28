import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HallOfFameTabs } from "@/components/discovery/HallOfFameTabs";
import { LaunchCard } from "@/components/discovery/LaunchCard";
import type { BuildWinnerItem } from "@/lib/build-winner-service";
import type { LaunchFeedItem } from "@/lib/launch-service";
import type { WinnerHistoryItem } from "@/lib/showcase-service";
import es from "@/messages/es.json";

function render(child: ReactElement) {
  const html = renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: "es", timeZone: "UTC", messages: { feed: es.feed, shared: es.shared, winnerHistory: es.winnerHistory } as never, children: child,
  }));
  return new JSDOM(html).window.document;
}

const launch: LaunchFeedItem = {
  id: "l1", blockId: "b1", userId: "u1", title: "Ship", description: "Barcos", imageUrl: "https://ship.dev/og.png",
  faviconUrl: "", link: "https://ship.dev", stack: ["React"], status: null, launch: null, upvoteCount: 12, featured: false,
  launchWeek: "2026-W52", launchedAt: "2026-12-20T00:00:00Z", user: { username: "ana", name: "Ana", image: null, pro: false, builderScore: 1 },
};
const card = (extra: Partial<LaunchFeedItem> = {}, voted = false) =>
  render(createElement(LaunchCard, { launch: { ...launch, ...extra }, rank: 1, voted, highlighted: false, onVote() {} }));

test("a launch shows its favicon, never the OG image, and links out with UTM", () => {
  const document = card();
  assert.ok(document.querySelector('img[src="https://www.google.com/s2/favicons?domain=ship.dev&sz=128"]'));
  assert.equal(document.querySelector('img[src$="og.png"]'), null);
  assert.equal(
    document.querySelector("h2 a")?.getAttribute("href"),
    "https://ship.dev/?utm_source=huevsite.io&utm_medium=referral&utm_campaign=builders_hunt&utm_content=feed_launch_card",
  );
});

test("a launch without a navigable link falls back to its initial and renders no external link", () => {
  for (const link of ["", "javascript:alert(1)"]) {
    const document = card({ link });
    assert.equal(document.querySelector("img"), null);
    assert.equal(document.querySelector("h2 a"), null);
    assert.equal(document.querySelector("li > span:nth-of-type(2)")?.textContent, "S");
  }
});

test("the vote button says what it does, the count and whether you voted", () => {
  const vote = (voted: boolean) => card({}, voted).querySelector("button[aria-pressed]")!;
  assert.equal(vote(false).getAttribute("aria-label"), "Votar Ship, 12 votos");
  assert.equal(vote(false).getAttribute("aria-pressed"), "false");
  assert.equal(vote(true).getAttribute("aria-pressed"), "true");
});

const winner = { username: "ana", name: "Ana", image: null, tagline: "Builder", builderScore: 900, week: "2026-W51" } as WinnerHistoryItem;
const build: BuildWinnerItem = {
  week: "2026-W51", launchId: "l1", title: "Ship", description: "Barcos", link: "https://ship.dev", faviconUrl: "",
  upvoteCount: 1, username: "beto", name: "Beto", image: null,
};
const hall = (builds: BuildWinnerItem[], initialTab: "builders" | "builds" = "builders") =>
  render(createElement(HallOfFameTabs, { winners: [winner], noteSlugs: { byWinner: { "ana::2026-w51": "ana-builder-2026-w51" }, legacyByUsername: {} }, builds, initialTab }));

test("the hall of fame opens on Builders and shows both counts", () => {
  const document = hall([build]);
  const tabs = Array.from(document.querySelectorAll('[aria-label="Premios"] button'));
  assert.deepEqual(tabs.map((tab) => [tab.textContent, tab.getAttribute("aria-pressed")]), [["Builders1", "true"], ["Builds1", "false"]]);
  assert.equal(document.querySelector('section[aria-label="Builds"]')?.hasAttribute("hidden"), true);
  const builders = document.querySelector('section[aria-label="Builders"]')!;
  assert.equal(builders.querySelector('a[href="/blog/ana-builder-2026-w51"]')?.textContent, es.winnerHistory.readPost);
  assert.ok(Array.from(builders.querySelectorAll('a[href="/ana"]')).some((a) => a.textContent === es.winnerHistory.profile));
});

test("a winning build shows week, favicon, votes, author and a safe product link", () => {
  const section = hall([build], "builds").querySelector('section[aria-label="Builds"]')!;
  assert.equal(section.hasAttribute("hidden"), false);
  assert.match(section.textContent!, /2026/);
  assert.match(section.textContent!, /1 voto/);
  assert.ok(section.querySelector('img[src*="domain=ship.dev"]'));
  assert.equal(section.querySelector('a[href="/beto"]')?.textContent, "B@beto");
  assert.match(section.querySelector('a[target="_blank"]')!.getAttribute("href")!, /^https:\/\/ship\.dev\/\?utm_source=huevsite\.io/);

  const unsafe = hall([{ ...build, link: "javascript:alert(1)" }], "builds");
  assert.equal(unsafe.querySelector('section[aria-label="Builds"] a[target="_blank"]'), null);
});

test("with no winning builds there is an empty state that leads to Builders Hunt", () => {
  const section = hall([], "builds").querySelector('section[aria-label="Builds"]')!;
  assert.ok(section.textContent!.includes(es.winnerHistory.buildsEmptyTitle));
  assert.ok(section.querySelector('a[href="/feed"]'));
});
