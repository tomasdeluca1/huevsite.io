import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import { NextIntlClientProvider } from "next-intl";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@/lib/supabase/client";
import messages from "@/messages/en.json";
import FeedPageClient from "@/app/feed/FeedPageClient";
import { featuredFallback } from "@/lib/featured-fallback";
import { parseSponsor } from "@/lib/sponsor";

const { feed, discovery, nav, shared } = messages;

/** Renderiza /feed con `respond` contestando GET /api/launches. */
async function renderFeed(t: TestContext, search: string, respond: (params: URLSearchParams, attempt: number) => Response | Promise<Response>) {
  const { window } = new JSDOM("<main></main>", { url: `http://localhost/feed${search}` });
  const globals = {
    window,
    self: window,
    document: window.document,
    navigator: window.navigator,
    localStorage: window.localStorage,
    IS_REACT_ACT_ENVIRONMENT: true,
    BroadcastChannel: undefined,
    requestAnimationFrame: (run: () => void) => setTimeout(run, 0),
    cancelAnimationFrame: clearTimeout,
  };
  const restoreGlobals = Object.entries(globals).map(([key, value]) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    return () => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    };
  });
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: "mock-publishable-key",
  };
  const container = window.document.querySelector("main")!;
  const root = createRoot(container);
  t.after(async () => {
    await act(async () => root.unmount());
    await createClient().auth.stopAutoRefresh();
    window.close();
    restoreGlobals.forEach((restore) => restore());
    process.env = env;
  });

  const requests: URLSearchParams[] = [];
  let started!: () => void;
  const requestStarted = new Promise<void>((resolve) => { started = resolve; });
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    const url = new URL(String(input), window.location.href);
    if (url.pathname === "/api/feed/sidebar") return Response.json({
      winner: null,
      topBuilders: [],
      pulse: { activeThisWeek: 0, newProjects: 0, endorsements: 0 },
      weekTopLaunches: [],
      topCommits: { year: [], month: [] },
      latestPosts: [],
    });
    assert.equal(url.pathname, "/api/launches");
    requests.push(url.searchParams);
    started();
    return respond(url.searchParams, requests.length);
  });

  const feedPage = createElement(PathnameContext.Provider, { value: "/feed" },
    createElement(SearchParamsContext.Provider, { value: new URLSearchParams(window.location.search) },
      createElement(FeedPageClient),
    ),
  );
  await act(async () => root.render(createElement(NextIntlClientProvider, {
    locale: "en", timeZone: "UTC", messages: { feed, discovery, nav, shared }, children: feedPage,
  })));
  await act(async () => { await requestStarted; });

  const button = (label: string) => Array.from(container.querySelectorAll("button")).find((el) => el.textContent?.trim() === label);
  const click = async (label: string) => {
    const el = button(label);
    assert.ok(el, `Expected a "${label}" button in: ${container.textContent}`);
    await act(async () => el.click());
  };
  return { window, container, requests, button, click, text: () => container.textContent! };
}

test("Builders Hunt retries the selected sort and only shows empty after success", async (t) => {
  const { container, requests, click, text } = await renderFeed(t, "?sort=top", (_params, attempt) =>
    attempt === 1
      ? Response.json({ error: "server_error" }, { status: 500 })
      : Response.json({ sort: "top", launches: [], votedIds: [] }));

  const alert = () => container.querySelector('[role="alert"]');
  assert.ok(alert(), "Expected a load error");
  assert.equal(text().includes(feed.launchesEmptyTitle), false);
  await click("Retry");

  assert.deepEqual(requests.map((params) => params.get("sort")), ["top", "top"]);
  assert.equal(alert(), null);
  assert.ok(text().includes(feed.launchesEmptyTitle));
});

test("the sort is a compact selector that reloads the list", async (t) => {
  freeze(t);
  const { window, container, requests } = await renderFeed(t, "?sort=top", server);
  const trigger = container.querySelector<HTMLButtonElement>(`button[aria-label="${feed.sortLabel}: Top voted"]`)!;
  assert.ok(trigger, "it opens on ?sort=");
  await act(async () => trigger.click());
  const options = Array.from(window.document.querySelectorAll<HTMLElement>('[role="option"]'));
  assert.deepEqual(options.map((option) => option.textContent), ["Trending", "Top voted", "Recent"]);
  await act(async () => options[2].click());
  assert.equal(requests.at(-1)!.get("sort"), "new");
});

test("the stack chips stay behind the Filters button, which shows the active one", async (t) => {
  freeze(t);
  const { container, button, click, text } = await renderFeed(t, "", () => Response.json({
    week: "2026-W53", currentWeek: "2026-W53", votedIds: [], weeks: [], nextWeek: null,
    launches: [{ ...item("one", "2026-W53"), stack: ["React"] }, { ...item("two", "2026-W53"), stack: ["Rust"] }],
  }));
  const group = () => container.querySelector(`[role="group"][aria-label="${feed.stackLabel}"]`);
  assert.equal(group(), null);
  await click(feed.filters);
  assert.ok(group());
  await click("Rust");
  assert.equal(text().includes("Build one"), false);
  assert.match(text(), /Build two/);
  assert.equal(button(`${feed.filters}: Rust`)?.getAttribute("aria-expanded"), "true");
  await click(feed.filterStackAll);
  assert.match(text(), /Build one/);
});

const item = (id: string, launchWeek: string) => ({
  id, blockId: `b-${id}`, userId: `u-${id}`, title: `Build ${id}`, description: "", imageUrl: "", faviconUrl: "", link: `https://${id}.dev`,
  stack: [], status: null, launch: null, upvoteCount: 1, featured: false, launchedAt: "2026-12-29T00:00:00.000Z", launchWeek,
  user: { username: id, name: id, image: null, pro: false, builderScore: 1 },
});
/** El servidor un miércoles de la 2026-W53, con historial y 2 agendados. */
const server = (params: URLSearchParams) => {
  const week = params.get("launch") ? "2026-W50" : params.get("week") ?? "2026-W53";
  return Response.json({
    week, currentWeek: "2026-W53", votedIds: [],
    launches: week === "2026-W51" ? [] : [item(week, week)],
    weeks: [{ week: "2026-W53", count: 1 }, { week: "2026-W52", count: 3 }, { week: "2026-W50", count: 1 }],
    nextWeek: { week: "2027-W01", startsAt: "2027-01-04T00:00:00.000Z", scheduledCount: 2 },
  });
};
const freeze = (t: TestContext) => t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-30T12:00:00.000Z") });

test("the feed opens on the current week, with the scheduled count and a way to schedule", async (t) => {
  freeze(t);
  const { container, requests, text } = await renderFeed(t, "", server);
  assert.equal(requests[0].has("week"), false);
  assert.match(text(), /Build 2026-W53/);
  assert.deepEqual(Array.from(container.querySelectorAll("main h1, main h2")).map((el) => el.textContent), [feed.title, "Build 2026-W53"], "one title, then the list");
  assert.match(text(), /2 builds are scheduled for next week/);
  const cta = container.querySelector('a[href="/dashboard?launch=next"]');
  assert.equal(cta?.textContent, feed.scheduleCta);
  assert.ok(container.querySelector('a[href="/builders-de-la-semana?tab=builds"]'));
});

test("past weeks can be picked from the feed, and coming back is one click", async (t) => {
  freeze(t);
  const { window, container, requests, click, text } = await renderFeed(t, "", server);
  const trigger = container.querySelector<HTMLButtonElement>(`button[aria-label="${feed.weekSelectLabel}: This week"]`)!;
  assert.ok(trigger, "the history selector is on the page");
  await act(async () => trigger.click());
  const options = Array.from(window.document.querySelectorAll<HTMLElement>('[role="option"]'));
  assert.deepEqual(options.map((option) => option.textContent), ["This week", "Dec 21 – Dec 27 · 3 builds", "Dec 7 – Dec 13 · 1 build"]);
  await act(async () => options[1].click());

  assert.equal(requests.at(-1)!.get("week"), "2026-W52");
  assert.equal(window.location.search, "?week=2026-W52");
  assert.match(text(), /Build 2026-W52/);
  assert.match(text(), /You're viewing the week of Dec 21 – Dec 27\./);
  assert.equal(text().includes("scheduled for next week"), false);

  await click(feed.weekBack);
  assert.equal(requests.at(-1)!.has("week"), false);
  assert.equal(window.location.search, "");
  assert.match(text(), /Build 2026-W53/);
});

test("old links keep working: ?week= opens that week, ?launch= the one it ran, and a future week the current one", async (t) => {
  for (const [search, week, launch, shown] of [
    ["?week=2026-W52", "2026-W52", null, /Dec 21 – Dec 27/],
    ["?week=2026-W51", "2026-W51", null, new RegExp(feed.weekPastEmpty)],
    ["?launch=0f8fad5b-d9cb-469f-a165-70867728950e", null, "0f8fad5b-d9cb-469f-a165-70867728950e", /Dec 7 – Dec 13/],
    ["?week=2027-W01", null, null, /Build 2026-W53/],
    ["?week=basura", null, null, /Build 2026-W53/],
  ] as const) {
    await t.test(search, async (t) => {
      freeze(t);
      const { requests, text } = await renderFeed(t, search, server);
      assert.deepEqual([requests[0].get("week"), requests[0].get("launch")], [week, launch]);
      assert.equal(requests.length, 1);
      assert.match(text(), shown);
    });
  }
});

test("without a featured company there is no slot, and the old #build-of-the-week anchor still opens the week's list", async (t) => {
  freeze(t);
  const { container, text } = await renderFeed(t, "#build-of-the-week", server);
  assert.match(text(), /Build 2026-W53/);
  assert.doesNotMatch(container.innerHTML, /anti ?-?web ?-?slop/i);
  assert.equal(container.querySelector('a[rel~="sponsored"]'), null);
});

test("Anti Web Slop shows in the same slot as a paid booking, with its logo and a short tagline", async (t) => {
  freeze(t);
  const sponsor = featuredFallback("2026-W53", "en")!;
  const { container, text } = await renderFeed(t, "", async (params) => Response.json({ ...await server(params).json(), sponsor }));
  const slots = container.querySelectorAll<HTMLAnchorElement>('a[rel~="sponsored"]');
  assert.equal(slots.length, 1);
  assert.match(slots[0].textContent!, /^Featured this week\s*Anti Web Slop/);
  assert.equal(new URL(slots[0].href).origin, "https://antiwebslop.com");
  assert.equal(slots[0].querySelector("img")?.getAttribute("src"), sponsor.logo_url);
  assert.doesNotMatch(text(), /sponsor/i);
  for (const locale of ["es", "en"] as const) {
    const creative = featuredFallback("2026-W53", locale)!;
    assert.deepEqual(parseSponsor({ ...creative }), creative, "it passes the same checks as a booking");
    assert.ok(creative.tagline.length <= 45, "two lines at most on a phone");
    assert.doesNotMatch(creative.tagline, /—/);
  }
});

test("a paid booking shows above the list as Featured, never as a sponsor", async (t) => {
  freeze(t);
  const { container, text } = await renderFeed(t, "", async (params) => Response.json({
    ...await server(params).json(),
    sponsor: { company_name: "Acme", website_url: "https://acme.example/", logo_url: "https://acme.example/logo.png", tagline: "Build something." },
  }));
  assert.match(container.querySelector('a[rel~="sponsored"]')!.textContent!, /^Featured this week\s*Acme/);
  assert.equal(container.querySelector('a[href="/feed/sponsor"]')?.textContent, "Feature your company on Builders Hunt");
  assert.doesNotMatch(text(), /sponsor/i);
});
