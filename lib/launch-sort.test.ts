import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FEATURED_PIN_MS,
  parseLaunchSort,
  sortLaunches,
  trendingScore,
  type SortableLaunch,
} from "./launch-sort";

const NOW = Date.parse("2026-12-21T12:00:00.000Z");

function launch(partial: Partial<SortableLaunch> & Pick<SortableLaunch, "id">): SortableLaunch {
  return {
    upvoteCount: 0,
    featured: false,
    launchedAt: "2026-12-20T12:00:00.000Z",
    ...partial,
  };
}

test("parseLaunchSort defaults to trending and accepts top and new", () => {
  assert.equal(parseLaunchSort(null), "trending");
  assert.equal(parseLaunchSort(""), "trending");
  assert.equal(parseLaunchSort("week"), "trending");
  assert.equal(parseLaunchSort("trending"), "trending");
  assert.equal(parseLaunchSort("top"), "top");
  assert.equal(parseLaunchSort("new"), "new");
});

test("top sorts by upvote_count desc, then launched_at desc", () => {
  const ranked = sortLaunches(
    [
      launch({ id: "old-many", upvoteCount: 10, launchedAt: "2026-12-01T00:00:00.000Z" }),
      launch({ id: "new-few", upvoteCount: 3, launchedAt: "2026-12-20T00:00:00.000Z" }),
      launch({ id: "new-many", upvoteCount: 10, launchedAt: "2026-12-18T00:00:00.000Z" }),
    ],
    "top",
    NOW,
  );
  assert.deepEqual(
    ranked.map((item) => item.id),
    ["new-many", "old-many", "new-few"],
  );
});

test("new sorts by launched_at desc regardless of votes", () => {
  const ranked = sortLaunches(
    [
      launch({ id: "older", upvoteCount: 50, launchedAt: "2026-12-01T00:00:00.000Z" }),
      launch({ id: "newest", upvoteCount: 1, launchedAt: "2026-12-21T00:00:00.000Z" }),
      launch({ id: "middle", upvoteCount: 9, launchedAt: "2026-12-10T00:00:00.000Z" }),
    ],
    "new",
    NOW,
  );
  assert.deepEqual(
    ranked.map((item) => item.id),
    ["newest", "middle", "older"],
  );
});

test("trending weights votes with recency so a fresh launch can beat a stale leader", () => {
  const stale = launch({ id: "stale", upvoteCount: 20, launchedAt: "2026-11-01T00:00:00.000Z" });
  const fresh = launch({ id: "fresh", upvoteCount: 8, launchedAt: "2026-12-21T10:00:00.000Z" });
  assert.ok(trendingScore(fresh.upvoteCount, fresh.launchedAt, NOW) > trendingScore(stale.upvoteCount, stale.launchedAt, NOW));
  const ranked = sortLaunches([stale, fresh], "trending", NOW);
  assert.deepEqual(
    ranked.map((item) => item.id),
    ["fresh", "stale"],
  );
});

test("trending pins featured launches only during the first 7 days", () => {
  const pinned = launch({
    id: "pinned",
    featured: true,
    upvoteCount: 1,
    launchedAt: new Date(NOW - 2 * 24 * 60 * 60 * 1000).toISOString(),
  });
  const expired = launch({
    id: "expired",
    featured: true,
    upvoteCount: 40,
    launchedAt: new Date(NOW - FEATURED_PIN_MS - 60_000).toISOString(),
  });
  const popular = launch({
    id: "popular",
    featured: false,
    upvoteCount: 30,
    launchedAt: new Date(NOW - 3 * 24 * 60 * 60 * 1000).toISOString(),
  });
  const ranked = sortLaunches([popular, expired, pinned], "trending", NOW);
  assert.equal(ranked[0].id, "pinned");
  assert.ok(ranked.findIndex((item) => item.id === "expired") > 0);
});
