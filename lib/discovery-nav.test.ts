import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import { NextIntlClientProvider } from "next-intl";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DiscoveryHeader } from "@/components/discovery/DiscoveryHeader";
import { DiscoveryLink } from "@/components/discovery/DiscoveryLink";
import { activeDiscoverySection, DISCOVERY_SECTIONS } from "@/lib/discovery-nav";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

function render(t: TestContext, child: ReturnType<typeof createElement>, pathname = "/") {
  const html = renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: "es", timeZone: "UTC", messages: { discovery: es.discovery, nav: es.nav },
    children: createElement(PathnameContext.Provider, { value: pathname }, child),
  }));
  const dom = new JSDOM(html);
  t.after(() => dom.window.close());
  return dom.window.document;
}
const link = (t: TestContext, props: ComponentProps<typeof DiscoveryLink>) =>
  render(t, createElement(DiscoveryLink, props)).querySelector("a")!;

test("the three sections keep their routes and are named in both languages", () => {
  assert.deepEqual(DISCOVERY_SECTIONS.map(({ id, href }) => [id, href]), [
    ["hunt", "/feed"], ["explore", "/explore"], ["ranking", "/leaderboard"],
  ]);
  for (const messages of [es, en]) {
    const copy = messages.discovery as Record<string, string>;
    for (const { nameKey, ctaKey } of DISCOVERY_SECTIONS) assert.ok(copy[nameKey] && copy[ctaKey]);
    assert.ok(copy.navLabel);
  }
});

test("only the section's own page is active", () => {
  assert.equal(activeDiscoverySection("/feed"), "hunt");
  assert.equal(activeDiscoverySection("/explore/"), "explore");
  assert.equal(activeDiscoverySection("/leaderboard"), "ranking");
  for (const path of ["", "/", "/feed/sponsor", "/explorer", "/builders-de-la-semana"]) {
    assert.equal(activeDiscoverySection(path), null, path);
  }
});

test("the header marks one tab per nav, with the indicator already in the server HTML", (t) => {
  const document = render(t, createElement(DiscoveryHeader), "/leaderboard");
  const navs = Array.from(document.querySelectorAll("nav"));
  assert.equal(navs.length, 2, "desktop and mobile");
  for (const nav of navs) {
    assert.equal(nav.getAttribute("aria-label"), es.discovery.navLabel);
    assert.deepEqual(Array.from(nav.querySelectorAll("a"), (a) => a.getAttribute("href")), ["/feed", "/explore", "/leaderboard"]);
    const current = nav.querySelectorAll('[aria-current="page"]');
    assert.equal(current.length, 1);
    assert.equal(current[0].getAttribute("href"), "/leaderboard");
    assert.ok(current[0].querySelector("span[aria-hidden]"));
    assert.equal(nav.querySelectorAll('[class*="bg-[var(--accent)]"]').length, 1, "lime only on the active line");
  }
  assert.equal(document.querySelectorAll("[style*=opacity]").length, 0, "nothing waits for JS to be visible");
});

test("logged out, login keeps its accessible name next to the tabs; logged in, it goes away", (t) => {
  const login = (document: Document) => Array.from(document.querySelectorAll("a")).find((a) => a.textContent === es.nav.login);
  assert.equal(login(render(t, createElement(DiscoveryHeader), "/feed"))?.getAttribute("href"), "/login");
  assert.equal(login(render(t, createElement(DiscoveryHeader, { currentUserId: "u-1" }), "/feed")), undefined);
});

test("logged out, the short CTA next to the tabs says what it creates", (t) => {
  const cta = render(t, createElement(DiscoveryHeader), "/feed").querySelector("a.btn-accent")!;
  assert.equal(cta.getAttribute("href"), "/login");
  assert.deepEqual(Array.from(cta.querySelectorAll("span"), (span) => span.textContent), [es.nav.buildCta, "Crear perfil"]);
  assert.equal(en.nav.create, "Create profile");
});

test("without tabs the header has no section nav", (t) => {
  assert.equal(render(t, createElement(DiscoveryHeader, { hideTabs: true })).querySelector("nav"), null);
});

test("DiscoveryLink names the section, or the action on buttons", (t) => {
  assert.equal(link(t, { section: "ranking" }).textContent, es.discovery.navRanking);
  assert.equal(link(t, { section: "explore", variant: "ghost" }).textContent, es.discovery.ctaExplore);
  assert.equal(link(t, { section: "hunt", variant: "card-cta" }).textContent, es.discovery.ctaBuildersHunt);
  assert.equal(link(t, { section: "ranking", label: "cta" }).textContent, es.discovery.ctaRanking);
});

test("DiscoveryLink takes a deep link and its own text, and keeps the icon", (t) => {
  const a = link(t, { section: "hunt", href: "/feed?launch=1", back: true, children: "Ver" });
  assert.equal(a.getAttribute("href"), "/feed?launch=1");
  assert.equal(a.textContent, "Ver");
  assert.equal(a.querySelectorAll("svg[aria-hidden]").length, 2, "back arrow and section icon");
});

test("no component links to a section by hand", () => {
  const root = join(__dirname, "..");
  const byHand = /(?:href|fallbackHref)(?:=|:\s*)\{?["'`]\/(?:feed|explore|leaderboard)(?:\?[^"'`]*)?["'`]|(?:push|redirect)\(["'`]\/(?:feed|explore|leaderboard)["'`]/;
  const offenders = ["app", "components"].flatMap((dir) =>
    (readdirSync(join(root, dir), { recursive: true }) as string[])
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
      .map((file) => join(dir, file))
      .filter((file) => byHand.test(readFileSync(join(root, file), "utf8"))));
  assert.deepEqual(offenders, []);
});
