import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createSupabaseAvancesStore } from "./avances-builders-store";
import { getLaunchBadge } from "./launch-badge";
import { getLaunchCalendar, getLaunches, getMonthTopLaunches, getStartedLaunchWeek, getWeekLaunches } from "./launch-service";
import { fetchAvanceOg, fetchLaunchOg, fetchTopLaunches } from "./og/shared";
import { fakeBackend, type Row } from "./test-support/fake-backend";

// Lo público fuera del feed (badge, OG, digests, avances) ante un agendado.

const BEFORE = "2026-12-27T23:59:59.000Z"; // domingo, 2026-W52
const MONDAY = "2026-12-28T00:00:00.000Z"; // 2026-W53
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

/** 1: publicado en la W52. 2: agendado para la W53. */
function setup(t: TestContext, now: string) {
  const launch = (n: number, launch_week: string, launched_at: string, scheduled: boolean, upvote_count: number): Row => ({
    id: id(n), block_id: id(n + 2), user_id: id(n + 4), launch_week, launched_at, scheduled, upvote_count,
    featured: false, created_at: "2026-12-23T12:00:00.000Z",
  });
  return fakeBackend(t, {
    now,
    tables: {
      project_launches: [
        launch(1, "2026-W52", "2026-12-23T12:00:00.000Z", false, 1),
        launch(2, "2026-W53", MONDAY, true, 9),
      ],
      blocks: [1, 2].map((n) => ({
        id: id(n + 2), user_id: id(n + 4), type: "project", visible: true, sub_site_id: null, created_at: "2026-11-01T00:00:00.000Z",
        data: { title: `Build ${n}`, link: `https://b${n}.dev` },
      })),
      profiles: [1, 2].map((n) => ({ id: id(n + 4), username: `builder${n}`, name: `Builder ${n}` })),
    },
  });
}

const publicView = async () => ({
  badge: (await getLaunchBadge(id(4)))?.title ?? null,
  week: await getStartedLaunchWeek(id(2)),
  feed: (await getLaunches("2026-W53")).launches.map((l) => l.title),
  og: (await fetchLaunchOg(id(2)))?.title ?? null,
  feedOg: (await fetchTopLaunches(3)).map((l) => l.title),
  avanceVotes: (await fetchAvanceOg(id(4), "launch", id(2)))?.upvotes,
  month: (await getMonthTopLaunches("2026-12-01T00:00:00.000Z", "2026-12-31T23:59:59.000Z")).map((l) => l.title),
  avances: (await createSupabaseAvancesStore().loadCandidates("2026-12-22T00:00:00.000Z"))
    .filter((c) => c.sourceType === "launch").map((c) => c.title),
});

test("before its Monday a scheduled launch is nowhere, only counted", async (t) => {
  setup(t, BEFORE);
  assert.deepEqual(await publicView(), {
    badge: null, week: null, feed: [], og: null, feedOg: ["Build 1"], avanceVotes: 0, month: ["Build 1"], avances: ["Build 1"],
  });
  assert.deepEqual(await getLaunchCalendar(), { weeks: [{ week: "2026-W52", count: 1 }], scheduledNextWeek: 1 });
  assert.equal((await getLaunchBadge(id(3)))?.title, "Build 1");
});

test("from Monday 00:00 UTC it is public everywhere, even with scheduled still true", async (t) => {
  const state = setup(t, MONDAY);
  assert.equal(state.rows("project_launches")[1].scheduled, true);
  assert.deepEqual(await publicView(), {
    badge: "Build 2", week: "2026-W53", feed: ["Build 2"], og: "Build 2", feedOg: ["Build 2", "Build 1"], avanceVotes: 9,
    month: ["Build 2", "Build 1"], avances: ["Build 1", "Build 2"],
  });
  assert.deepEqual(await getLaunchCalendar(), {
    weeks: [{ week: "2026-W53", count: 1 }, { week: "2026-W52", count: 1 }], scheduledNextWeek: 0,
  });
  // Lo que usan el digest de los viernes y el cierre de Build of the Week.
  assert.deepEqual((await getWeekLaunches("2026-W53")).launches.map((l) => l.title), ["Build 2"]);
  assert.deepEqual((await getWeekLaunches("2026-W52")).launches.map((l) => l.title), ["Build 1"]);
});
