import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import { NextIntlClientProvider } from "next-intl";
import { act } from "react";
import { createRoot } from "react-dom/client";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import { LeaderboardClient } from "./LeaderboardClient";

const messages = en.leaderboard;
const scoreLeader = { id: "score-leader", username: "score-leader", name: "Score Leader", builder_score: 900, followers_count: 10 };
const followersLeader = { id: "followers-leader", username: "followers-leader", name: "Followers Leader", builder_score: 200, followers_count: 80 };

/** Builders b1, b2... con score descendente. */
function builders(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => {
    const n = from + i;
    return { id: `b${n}`, username: `b${n}`, name: `Builder ${n}`, builder_score: 2000 - n, github_commits_year: 500 - n, github_commits_month: 100 - n };
  });
}

async function renderLeaderboard(
  t: TestContext,
  respond: (params: URLSearchParams, attempt: number) => Response | Promise<Response>,
  { currentUserId, reducedMotion = false }: { currentUserId?: string; reducedMotion?: boolean } = {}
) {
  const { window } = new JSDOM("<main></main>", { url: "http://localhost/leaderboard" });
  window.matchMedia = ((query: string) => ({ matches: reducedMotion && query.includes("reduce") })) as typeof window.matchMedia;
  const globals = { window, self: window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true };
  const restoreGlobals = Object.entries(globals).map(([key, value]) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    return () => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    };
  });
  const container = window.document.querySelector("main")!;
  const root = createRoot(container);
  t.after(async () => {
    await act(async () => root.unmount());
    window.close();
    restoreGlobals.forEach((restore) => restore());
  });

  const requests: URLSearchParams[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const { pathname, searchParams } = new URL(url, window.location.href);
    assert.equal(pathname, "/api/explore");
    requests.push(searchParams);
    return respond(searchParams, requests.length);
  });

  await act(async () => {
    root.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={{ leaderboard: messages }}>
        <LeaderboardClient currentUserId={currentUserId} />
      </NextIntlClientProvider>
    );
  });

  const findButton = (label: string) =>
    Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes(label));
  return {
    window,
    container,
    requests,
    sorts: () => requests.map((params) => params.get("sort")),
    rankings: () => Array.from(container.querySelectorAll("h3"), (heading) => heading.textContent),
    alert: () => container.querySelector('[role="alert"]')?.textContent,
    findButton,
    click: async (label: string) => {
      const button = findButton(label);
      assert.ok(button, `Expected a ${label} button`);
      await act(async () => button.click());
    },
  };
}

test("Leaderboard keeps Followers ranked first when an older Builder Score response arrives last", async (t) => {
  let releaseScore!: (response: Response) => void;
  const scoreResponse = new Promise<Response>((resolve) => { releaseScore = resolve; });
  const { sorts, rankings, click } = await renderLeaderboard(t, (params) => {
    if (params.get("sort") === "score") return scoreResponse;
    assert.equal(params.get("sort"), "followers");
    return Response.json({ profiles: [followersLeader, scoreLeader] });
  });

  assert.deepEqual(sorts(), ["score"]);
  await click(messages.tab_followers);
  assert.deepEqual(sorts(), ["score", "followers"]);
  const followersOrder = ["Followers Leader", "Score Leader"];
  assert.deepEqual(rankings(), followersOrder);

  await act(async () => { releaseScore(Response.json({ profiles: [scoreLeader, followersLeader] })); });
  assert.deepEqual(rankings(), followersOrder);
});

test("each tab asks for its own order and never pins winners or Pro", async (t) => {
  const { requests, findButton, click } = await renderLeaderboard(t, () => Response.json({ profiles: [scoreLeader] }));

  for (const tab of ["followers", "nominations", "endorsements", "score"] as const) {
    await click(messages[`tab_${tab}`]);
    const params = requests.at(-1)!;
    assert.equal(params.get("sort"), tab);
    assert.notEqual(params.get("filter"), "score");
    assert.equal(params.get("page"), "0");
    assert.equal(params.get("limit"), "50");
    assert.equal(findButton(messages[`tab_${tab}`])!.getAttribute("aria-pressed"), "true");
  }
});

test("the period toggle only shows on Commits and switches between year and month", async (t) => {
  const { container, sorts, findButton, click } = await renderLeaderboard(t, () => Response.json({ profiles: builders(1, 4) }));
  assert.equal(findButton(messages.commits_range_month), undefined);

  await click(messages.tab_commits);
  assert.equal(findButton(messages.commits_range_year)!.getAttribute("aria-pressed"), "true");
  assert.match(container.textContent!, /499/);

  await click(messages.commits_range_month);
  assert.equal(findButton(messages.commits_range_month)!.getAttribute("aria-pressed"), "true");
  assert.equal(findButton(messages.commits_range_year)!.getAttribute("aria-pressed"), "false");
  assert.match(container.textContent!, /99/);
  assert.doesNotMatch(container.textContent!, /499/);
  assert.deepEqual(sorts(), ["score", "commits_year", "commits_month"]);

  await click(messages.tab_followers);
  assert.equal(findButton(messages.commits_range_month), undefined);
});

test("shows a skeleton while loading, not an empty state", async (t) => {
  let release!: (response: Response) => void;
  const { container, rankings } = await renderLeaderboard(t, () => new Promise<Response>((resolve) => { release = resolve; }));
  assert.ok(container.querySelector('[aria-busy="true"] .huev-skeleton'));
  assert.equal(container.querySelector('[role="status"]')?.textContent, messages.loading);
  assert.ok(!container.textContent!.includes(messages.empty));

  await act(async () => { release(Response.json({ profiles: builders(1, 4) })); });
  assert.equal(container.querySelector('[aria-busy="true"]'), null);
  assert.equal(rankings().length, 4);
});

test("a failed load shows the error and Retry recovers it", async (t) => {
  t.mock.method(console, "error", () => {});
  const { container, requests, rankings, alert, click } = await renderLeaderboard(t, (_, attempt) =>
    attempt === 1 ? Response.json({ error: "DB Error" }, { status: 500 }) : Response.json({ profiles: [scoreLeader] })
  );
  assert.equal(alert(), messages.loadError);
  assert.ok(!container.textContent!.includes(messages.empty));

  await click(messages.retry);
  assert.equal(requests.length, 2);
  assert.equal(alert(), undefined);
  assert.deepEqual(rankings(), ["Score Leader"]);
});

test("a tab that fails does not leave the previous ranking under the new metric", async (t) => {
  t.mock.method(console, "error", () => {});
  const { rankings, alert, click } = await renderLeaderboard(t, (params) => {
    if (params.get("sort") === "followers") throw new TypeError("Failed to fetch");
    return Response.json({ profiles: [scoreLeader] });
  });
  await click(messages.tab_followers);
  assert.equal(alert(), messages.loadError);
  assert.deepEqual(rankings(), []);

  await click(messages.tab_score);
  assert.equal(alert(), undefined);
  assert.deepEqual(rankings(), ["Score Leader"]);
});

test("Load more keeps the list on failure and retries the same page", async (t) => {
  t.mock.method(console, "error", () => {});
  const { container, requests, rankings, alert, findButton, click } = await renderLeaderboard(t, (params, attempt) => {
    if (params.get("page") === "0") return Response.json({ profiles: builders(1, 50), hasMore: true });
    return attempt === 2 ? new Response(null, { status: 500 }) : Response.json({ profiles: builders(51, 60), hasMore: false });
  });

  await click(messages.loadMore);
  assert.equal(alert(), messages.loadMoreError);
  assert.equal(rankings().length, 50);

  await click(messages.retry);
  assert.deepEqual(requests.map((params) => params.get("page")), ["0", "1", "1"]);
  assert.equal(alert(), undefined);
  assert.equal(rankings().length, 60);
  assert.equal(findButton(messages.loadMore), undefined);
  assert.match(container.querySelector('a[href="/b60"]')!.textContent!, /^60/);
});

test("an empty ranking explains itself, with its own copy on Commits", async (t) => {
  const { container, alert, click } = await renderLeaderboard(t, () => Response.json({ profiles: [], hasMore: false }));
  assert.ok(container.textContent!.includes(messages.empty));
  assert.ok(container.querySelector('a[href="/explore"]'));
  assert.equal(alert(), undefined);

  await click(messages.tab_commits);
  assert.ok(container.textContent!.includes(messages.emptyCommits));
});

for (const { id, rank, reducedMotion, behavior } of [
  { id: "b2", rank: 2, reducedMotion: false, behavior: "smooth" },
  { id: "b7", rank: 7, reducedMotion: true, behavior: "instant" },
]) {
  test(`the current user sees rank #${rank} and jumps to it (${behavior})`, async (t) => {
    const { window, container, findButton, click } = await renderLeaderboard(
      t,
      () => Response.json({ profiles: builders(1, 10) }),
      { currentUserId: id, reducedMotion }
    );
    const mine = container.querySelector(`a[href="/${id}"]`)!;
    const labelled = Array.from(container.querySelectorAll("a")).filter((link) =>
      Array.from(link.querySelectorAll("span")).some((span) => span.textContent === messages.you)
    );
    assert.deepEqual(labelled, [mine]);

    const strip = findButton(messages.myPosition)!;
    assert.match(strip.textContent!, new RegExp(`#${rank} 1,${2000 - rank - 1000} pts`));

    const scrolls: unknown[] = [];
    window.HTMLElement.prototype.scrollIntoView = function (options) { scrolls.push([this, options]); };
    await click(messages.myPosition);
    assert.deepEqual(scrolls, [[mine, { behavior, block: "center" }]]);
    assert.equal(window.document.activeElement, mine);
  });
}

test("there is no position strip for visitors or builders outside the loaded ranking", async (t) => {
  const { container, findButton } = await renderLeaderboard(
    t,
    () => Response.json({ profiles: builders(1, 10) }),
    { currentUserId: "someone-else" }
  );
  assert.equal(findButton(messages.myPosition), undefined);
  assert.equal(container.querySelector("#my-rank"), null);
});

test("the leaderboard copy has the same keys in both languages and no em dashes", () => {
  assert.deepEqual(Object.keys(es.leaderboard), Object.keys(en.leaderboard));
  for (const copy of [...Object.values(es.leaderboard), ...Object.values(en.leaderboard)]) {
    assert.doesNotMatch(copy, /—/);
  }
});
