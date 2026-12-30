import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { CommunityValue } from "../components/landing/CommunityValue";
import { CreatorStrip } from "../components/landing/CreatorStrip";
import { Reveal } from "../components/landing/Reveal";
import en from "../messages/en.json";
import es from "../messages/es.json";
import { TOMAS_PROJECTS } from "./creator";
import { armReveal, REVEAL_FALLBACK_MS } from "./reveal";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

type Fire = (isIntersecting: boolean) => void;

/** Un elemento a `top` px del borde de arriba, en una ventana de 768 px de alto. */
function setup(t: TestContext, { top = 2000, reduce = false, observer = true } = {}) {
  const { window } = new JSDOM("<div id='x'>contenido</div>");
  let fire: Fire = () => assert.fail("nadie está observando");
  class FakeObserver {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      fire = (isIntersecting) => callback([{ isIntersecting }]);
    }
    observe() {}
    disconnect() {}
  }
  const matchMedia = () => ({ matches: reduce });
  Object.assign(window, { matchMedia }, observer ? { IntersectionObserver: FakeObserver } : {});
  // armReveal llama a los timers de window: se mockean los globales y se reenvían.
  t.mock.timers.enable({ apis: ["setTimeout"] });
  Object.assign(window, { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout });
  const previous = { window: globalThis.window, IntersectionObserver: globalThis.IntersectionObserver };
  Object.assign(globalThis, { window, IntersectionObserver: FakeObserver });
  t.after(() => { Object.assign(globalThis, previous); });

  const el = window.document.getElementById("x")!;
  el.getBoundingClientRect = () => ({ top }) as DOMRect;
  return { el, fire: ((hit) => fire(hit)) as Fire };
}

test("content below the fold is armed and revealed when it scrolls into view", (t) => {
  const { el, fire } = setup(t);
  armReveal(el);
  assert.equal(el.dataset.reveal, "armed");
  fire(false);
  t.mock.timers.tick(REVEAL_FALLBACK_MS * 2);
  assert.equal(el.dataset.reveal, "armed", "a working observer keeps waiting for the scroll");
  fire(true);
  assert.equal(el.dataset.reveal, "in");
});

test("an observer that never answers still reveals the content", (t) => {
  const { el } = setup(t);
  armReveal(el);
  t.mock.timers.tick(REVEAL_FALLBACK_MS);
  assert.equal(el.dataset.reveal, "in");
});

test("content on screen, reduced motion and old browsers are never touched", async (t) => {
  for (const options of [{ top: 100 }, { reduce: true }, { observer: false }]) {
    await t.test(JSON.stringify(options), (t) => {
      const { el } = setup(t, options);
      assert.equal(armReveal(el), undefined);
      assert.equal(el.dataset.reveal, undefined);
    });
  }
});

test("unmounting removes the armed state", (t) => {
  const { el } = setup(t);
  armReveal(el)!();
  assert.equal(el.dataset.reveal, undefined);
});

test("the home styles never hide content and only animate transform and opacity", () => {
  const css = read("../app/globals.css");
  const home = css.slice(css.indexOf("Home (.landing-home)")).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(home.includes('[data-reveal="armed"]'));
  const opacities = Array.from(home.matchAll(/opacity:\s*([\d.]+)/g), (m) => Number(m[1]));
  assert.ok(opacities.length > 0 && opacities.every((value) => value >= 0.35), String(opacities));
  for (const value of Array.from(home.matchAll(/transition:\s*([^;]+);/g), (m) => m[1])) {
    const props = value.replace(/\([^)]*\)/g, "").split(",").map((part) => part.trim().split(" ")[0]);
    assert.ok(props.every((prop) => ["transform", "opacity", "none"].includes(prop)), value);
  }
  assert.match(home, /prefers-reduced-motion: reduce/);

  const board = read("../components/landing/TestimonialFaceBoard.module.css");
  assert.match(board, /\.armed \.drop \{\s*opacity: 0\.35;/);
  assert.match(board, /@keyframes hv-snap \{\s*0% \{ opacity: 0\.35;/);
});

function render(node: ReactElement, locale: "es" | "en" = "es") {
  return renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale,
    timeZone: "UTC",
    messages: { landing: (locale === "en" ? en : es).landing },
    children: node,
  }));
}

test("server HTML ships visible", () => {
  assert.equal(render(createElement(Reveal, { children: "hola" })), "<div>hola</div>");
  // Con framer, un initial en 0 sale así en el HTML: el precio quedaba invisible sin JS.
  assert.doesNotMatch(read("../components/landing/LandingPageClient.tsx"), /whileInView/);
  assert.match(read("../components/landing/BuilderSpotlightCard.tsx"), /<AnimatePresence mode="wait" initial=\{false\}>/);
});

test("the single founder block keeps the bio links and every project", () => {
  const html = render(createElement(CreatorStrip, { founderQuote: "Cita del admin" }));
  assert.match(html, /id="quien-lo-hizo"/);
  assert.match(html, /“Cita del admin”/);
  assert.match(html, /href="\/tomidelu"/);
  assert.match(html, /https:\/\/huevsite\.studio/);
  for (const project of TOMAS_PROJECTS) assert.ok(html.includes(project.name), project.name);

  const video = render(createElement(CreatorStrip, { founderVideoUrl: "https://youtu.be/abc123" }));
  assert.match(video, /src="https:\/\/www\.youtube\.com\/embed\/abc123"/);
});

test("the community panel leads to the three discovery pages and never fakes data", () => {
  const props = { builders: [], winners: [], loggedIn: false, onTrack: () => {} };
  const empty = render(createElement(CommunityValue, props));
  for (const href of ["/feed", "/explore", "/leaderboard"]) assert.ok(empty.includes(`href="${href}"`), href);
  assert.doesNotMatch(empty, /<ol|<img|builders-de-la-semana/);

  const winner = { week: "2026-W52", username: "fixture_builder", name: "Fixture Builder", image: null, tagline: null, builderScore: 1234 };
  const html = render(createElement(CommunityValue, { ...props, winners: [winner] }), "en");
  assert.match(html, /href="\/fixture_builder"/);
  assert.match(html, /1,234 pts/);
});

test("the landing keeps its SEO, legal and conversion anchors", () => {
  const source = read("../components/landing/LandingPageClient.tsx");
  for (const id of ["precios", "preguntas"]) assert.ok(source.includes(`id="${id}"`), id);
  for (const href of ["/privacy", "/terms", "/explore", "/builders", "/linktree", "/precios", "/feed", "/leaderboard"]) {
    assert.ok(source.includes(`href="${href}"`), href);
  }
  assert.match(source, /<h1/);
  assert.match(source, /<p data-speakable/);
  assert.match(source, /<HuevsiteFamily \/>/);
  assert.match(source, /trackEvent\(eventName, \{ ab: heroAbVariant/);
  assert.match(source, /\$\{HERO_VARIANT_KEY\}=\$\{heroAbVariant\}/);
});

test("landing and footer copy stays in sync between languages", () => {
  for (const section of ["landing", "footer"] as const) {
    assert.deepEqual(Object.keys(es[section]).sort(), Object.keys(en[section]).sort());
    for (const copy of [...Object.values(es[section]), ...Object.values(en[section])]) {
      assert.doesNotMatch(copy, /—|sponsor/i);
    }
  }
});
