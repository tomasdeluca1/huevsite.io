import "next/dist/server/node-environment";
import assert from "node:assert/strict";
import dns from "node:dns";
import { test, type TestContext } from "node:test";
import { requestAsyncStorage } from "next/dist/client/components/request-async-storage.external";
import { RequestAsyncStorageWrapper } from "next/dist/server/async-storage/request-async-storage-wrapper";
import { NextRequest } from "next/server";
import { GET as GET_FEED, POST } from "@/app/api/launches/route";
import { GET as GET_QUOTA } from "@/app/api/launches/quota/route";
import { createLaunch } from "@/lib/launch-service";
import { DELETE as UNVOTE, POST as VOTE } from "@/app/api/launches/[id]/upvote/route";
import { createSupabaseMcpStore } from "@/lib/mcp/supabase-store";
import { announceLaunch } from "@/lib/mcp/tools";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { applyOwnVote, findMissingOwnVotes } from "@/scripts/backfill-own-votes";

// El camino entero (ruta + servicio) contra un PostgREST mínimo en memoria.

const ANA = "f3eb3815-eea6-45a3-b981-b3b29a9f0ac2";
const BETO = "7f82fa55-8d26-4ead-89a1-b5a4d71f947b";
const WEDNESDAY = "2026-12-16T15:00:00.000Z"; // 2026-W51
const NEXT_MONDAY = "2026-12-21T00:00:00.000Z"; // 2026-W52

type Launch = { id: string; block_id: string; user_id: string; launch_week: string; launched_at: string; upvote_count?: number; scheduled?: boolean };

function setup(t: TestContext, { pro = [ANA, BETO], launches = [] as Launch[], insertError = null as null | { code: string; message: string }, voteError = null as null | { code: string; message: string } } = {}) {
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: "mock-publishable-key",
    SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key",
  };
  t.after(() => { process.env = env; });
  t.mock.timers.enable({ apis: ["Date"], now: new Date(WEDNESDAY) });

  // Lanzar busca el logo en el sitio del producto: acá ningún sitio existe.
  t.mock.method(dns.promises, "lookup", async () => { throw new Error("offline"); });

  let viewer: string | null = null;
  const matches = (row: Record<string, unknown>, params: URLSearchParams) =>
    Array.from(params).every(([column, filter]) => {
      if (["select", "limit", "order", "columns"].includes(column)) return true;
      const [, op, value] = /^(\w+)\.(.*)$/.exec(filter)!;
      const cell = String(row[column]);
      if (op === "eq") return cell === value;
      if (op === "gte") return cell >= value;
      if (op === "lte") return cell <= value;
      if (op === "in") return value.slice(1, -1).split(",").includes(cell);
      return assert.fail(`Unexpected filter ${column}=${filter}`);
    });
  const blocks = [ANA, BETO].flatMap((user_id) => ["a", "b"].map((n) => ({
    id: `${user_id}-${n}`, user_id, type: "project",
    data: { title: n, link: `https://${n}.dev` } as Record<string, unknown>,
  })));
  const profiles = [ANA, BETO].map((id) => ({
    id, username: id.slice(0, 4), name: null, image: null, builder_score: 0,
    subscription_tier: pro.includes(id) ? "pro" : "free", pro_since: null,
  }));
  const upvotes: Record<string, unknown>[] = [];
  const tables: Record<string, Record<string, unknown>[]> = {
    project_launches: launches, blocks, profiles, project_upvotes: upvotes, sponsor_bookings: [],
  };

  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === "/auth/v1/user") return Response.json({ id: viewer });
    const table = url.pathname.replace("/rest/v1/", "");
    const rows = tables[table] ?? assert.fail(`Unexpected request: ${url}`);
    if (init?.method === "POST") {
      if (insertError && table === "project_launches") {
        // El otro pedido ganó la carrera: su fila ya está.
        launches.push({ id: "launch-race", block_id: `${ANA}-b`, user_id: ANA, launch_week: "2026-W51", launched_at: WEDNESDAY });
        return Response.json(insertError, { status: 409 });
      }
      const vote = table === "project_upvotes" ? JSON.parse(String(init.body)) : null;
      if (vote && voteError) return Response.json(voteError, { status: 500 });
      if (vote && upvotes.some((other) => other.project_launch_id === vote.project_launch_id && other.voter_id === vote.voter_id)) {
        return Response.json({ code: "23505", message: "duplicate key value violates unique constraint" }, { status: 409 });
      }
      const row = { id: `launch-${launches.length + 1}`, launched_at: new Date().toISOString(), ...JSON.parse(String(init.body)) };
      rows.push(row);
      return Response.json(row, { status: 201 });
    }
    const found = rows.filter((row) => matches(row, url.searchParams));
    if (init?.method === "DELETE") {
      for (const row of found) rows.splice(rows.indexOf(row), 1);
      return new Response(null, { status: 204 });
    }
    if (init?.method === "PATCH") {
      for (const row of found) Object.assign(row, JSON.parse(String(init.body)));
      return new Response(null, { status: 204 });
    }
    if (url.searchParams.get("order") === "launch_week.desc") found.sort((a, b) => (String(a.launch_week) < String(b.launch_week) ? 1 : -1));
    const headers = { "content-range": `0-0/${found.length}` };
    if (init?.method === "HEAD") return new Response(null, { headers });
    const single = new Headers(init?.headers).get("accept")?.includes("vnd.pgrst.object");
    return Response.json(single ? found[0] : found, { headers });
  });

  const run = (as: string | null, handler: (req: NextRequest) => Promise<Response>, body?: unknown, query = "") => {
    viewer = as;
    const req = new NextRequest(`http://localhost/api/launches${query}`, body ? { method: "POST", body: JSON.stringify(body) } : undefined);
    if (as) {
      req.cookies.set("sb-supabase-auth-token", JSON.stringify({
        access_token: "mock-access-token",
        refresh_token: "mock-refresh-token",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: as },
      }));
    }
    return RequestAsyncStorageWrapper.wrap(requestAsyncStorage, { req }, () => handler(req));
  };
  return {
    launches,
    blocks,
    upvotes,
    launch: (as: string, block: "a" | "b", week?: string) => run(as, POST, { blockId: `${as}-${block}`, week }),
    quota: (as: string | null) => run(as, GET_QUOTA),
    feed: (as: string | null, query = "") => run(as, GET_FEED, undefined, query),
    vote: (as: string | null, id: string) => run(as, (req) => VOTE(req, { params: { id } })),
    unvote: (as: string | null, id: string) => run(as, (req) => UNVOTE(req, { params: { id } })),
    travel: (iso: string) => t.mock.timers.setTime(Date.parse(iso)),
  };
}

test("the first launch of the week goes through", async (t) => {
  const { launch, launches } = setup(t);
  const response = await launch(ANA, "a");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true, launchId: "launch-1", week: "2026-W51", scheduled: false, startsAt: "2026-12-14T00:00:00.000Z",
  });
  assert.equal(launches.length, 1);
});

test("a second product in the same week gets a 429 with the return date, Pro included", async (t) => {
  const { launch, launches } = setup(t);
  await launch(ANA, "a");
  const response = await launch(ANA, "b");
  assert.equal(response.status, 429);
  const { error, ...rest } = await response.json();
  assert.deepEqual(rest, {
    code: "WEEKLY_LAUNCH_LIMIT",
    launchWeek: "2026-W51",
    nextAvailableAt: NEXT_MONDAY,
    existingLaunchId: "launch-1",
  });
  assert.match(error, /1 producto por builder por semana.*lunes 21 de diciembre/);
  assert.equal(error.includes("—"), false);
  assert.equal(launches.length, 1);
});

test("another builder can launch in the same week", async (t) => {
  const { launch } = setup(t);
  await launch(ANA, "a");
  assert.equal((await launch(BETO, "a")).status, 200);
});

test("the same builder can launch again from the announced date, and not a moment before", async (t) => {
  const { launch, travel } = setup(t);
  await launch(ANA, "a");
  travel("2026-12-20T23:59:59.000Z");
  assert.equal((await launch(ANA, "b")).status, 429);
  travel(NEXT_MONDAY);
  const response = await launch(ANA, "b");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).week, "2026-W52");
});

test("a Free builder is promised the first day both caps allow, and it works that day", async (t) => {
  const { launch, travel } = setup(t, { pro: [] });
  await launch(ANA, "a");
  const blocked = await launch(ANA, "b");
  assert.equal(blocked.status, 429);
  const { nextAvailableAt } = await blocked.json();
  assert.equal(nextAvailableAt, "2027-01-01T00:00:00.000Z");
  travel(NEXT_MONDAY);
  assert.deepEqual(await (await launch(ANA, "b")).json(), { error: "monthly_limit" });
  travel(nextAvailableAt);
  assert.equal((await launch(ANA, "b")).status, 200);
});

test("scheduling is limited to one product per target week too", async (t) => {
  const { launch } = setup(t);
  assert.equal((await launch(ANA, "a", "2026-W52")).status, 200);
  const response = await launch(ANA, "b", "2026-W52");
  assert.equal(response.status, 429);
  assert.equal((await response.json()).launchWeek, "2026-W52");
  assert.equal((await launch(ANA, "b")).status, 200, "the current week is still free");
});

test("a made-up week cannot be used to skip the limit", async (t) => {
  const { launch, launches } = setup(t);
  await launch(ANA, "a");
  for (const week of ["basura", "2026-W99", "2026-W00"]) {
    const response = await launch(ANA, "b", week);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "invalid_week" });
  }
  assert.equal(launches.length, 1);
});

test("every plan can hold one build this week and one next week, never two in the same one", async (t) => {
  for (const pro of [[ANA], []]) {
    await t.test(pro.length ? "Pro" : "Free", async (t) => {
      const { launch, launches, travel } = setup(t, { pro });
      // Con la próxima semana en otro mes, Free también entra en las dos.
      travel("2026-12-30T12:00:00.000Z"); // 2026-W53
      assert.equal((await launch(ANA, "a")).status, 200);
      const scheduled = await launch(ANA, "b", "2027-W01");
      assert.equal(scheduled.status, 200);
      assert.deepEqual(await scheduled.json(), {
        ok: true, launchId: "launch-2", week: "2027-W01", scheduled: true, startsAt: "2027-01-04T00:00:00.000Z",
      });
      assert.deepEqual(launches.map((row) => [row.launch_week, row.scheduled, row.launched_at]), [
        ["2026-W53", false, "2026-12-30T12:00:00.000Z"],
        ["2027-W01", true, "2027-01-04T00:00:00.000Z"],
      ]);
    });
  }
});

test("Free: the monthly cap also covers next week when it falls in the same month", async (t) => {
  const { launch, launches } = setup(t, { pro: [] });
  await launch(ANA, "a");
  const response = await launch(ANA, "b", "2026-W52"); // lunes 21, sigue siendo diciembre
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "monthly_limit" });
  assert.equal(launches.length, 1);
});

test("nobody on Free schedules past next week, and past weeks are rejected", async (t) => {
  const { launch, launches } = setup(t, { pro: [BETO] });
  const tooFar = await launch(ANA, "a", "2026-W53");
  assert.equal(tooFar.status, 403);
  assert.deepEqual(await tooFar.json(), { error: "pro_required_to_schedule" });
  assert.equal((await launch(BETO, "a", "2026-W53")).status, 200, "Pro keeps what it had");
  assert.deepEqual(await (await launch(ANA, "a", "2026-W50")).json(), { error: "past_week" });
  assert.equal(launches.length, 1);
});

test("two requests at once: the unique index turns the loser into the weekly limit", async (t) => {
  const { launch } = setup(t, {
    insertError: { code: "23505", message: 'duplicate key value violates unique constraint "uq_project_launches_user_week"' },
  });
  const response = await launch(ANA, "a");
  assert.equal(response.status, 429);
  const { code, existingLaunchId } = await response.json();
  assert.deepEqual([code, existingLaunchId], ["WEEKLY_LAUNCH_LIMIT", "launch-race"]);
});

const feedIds = async (response: Response) => (await response.json()).launches.map((item: { id: string }) => item.id);

test("a scheduled build stays out of every public response until its Monday, then shows up by itself", async (t) => {
  const { launch, feed, travel } = setup(t);
  await launch(BETO, "a");
  await launch(ANA, "a", "2026-W52");

  const sneaky = ["", "?week=2026-W52", "?launch=launch-2", "?week=2026-W99", "?sort=new"];
  travel("2026-12-20T23:59:59.999Z");
  for (const query of sneaky) {
    const body = await (await feed(BETO, query)).json();
    assert.equal(body.week, "2026-W51", query);
    assert.deepEqual(body.launches.map((item: { id: string }) => item.id), ["launch-1"], query);
    assert.deepEqual(body.weeks, [{ week: "2026-W51", count: 1 }]);
    assert.deepEqual(body.nextWeek, { week: "2026-W52", startsAt: NEXT_MONDAY, scheduledCount: 1 });
    assert.equal(JSON.stringify(body).includes("launch-2"), false, "not even its id");
  }

  travel(NEXT_MONDAY);
  const body = await (await feed(BETO)).json();
  assert.equal(body.week, "2026-W52");
  assert.deepEqual(body.launches.map((item: { id: string }) => item.id), ["launch-2"]);
  assert.equal(body.launches[0].launchedAt, NEXT_MONDAY);
  assert.deepEqual(body.weeks, [{ week: "2026-W52", count: 1 }, { week: "2026-W51", count: 1 }]);
  assert.equal(body.nextWeek.scheduledCount, 0);
});

test("past weeks are reachable by ?week=, and a shared launch opens the week it ran", async (t) => {
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
  const { launch, feed } = setup(t, {
    launches: [{ id, block_id: `${BETO}-a`, user_id: BETO, launch_week: "2026-W49", launched_at: "2026-12-02T12:00:00.000Z" }],
  });
  await launch(ANA, "a");
  assert.deepEqual(await feedIds(await feed(null)), ["launch-2"]);
  assert.deepEqual(await feedIds(await feed(null, "?week=2026-W49")), [id]);
  assert.deepEqual(await feedIds(await feed(null, `?launch=${id}`)), [id]);
  assert.deepEqual(await feedIds(await feed(null, `?launch=${id}%26week=2026-W51`)), [id], "the launch wins over a mangled week");
  assert.deepEqual(await feedIds(await feed(null, "?week=2026-W48")), [], "an empty week is empty, not the current one");
});

test("the vote is rejected before the launch week starts and accepted from Monday 00:00 UTC", async (t) => {
  const { launch, vote, unvote, upvotes, launches, travel } = setup(t);
  await launch(ANA, "a", "2026-W52");
  travel("2026-12-20T23:59:59.999Z");
  for (const voter of [BETO, ANA]) {
    const early = await vote(voter, "launch-1");
    assert.equal(early.status, 403);
    assert.deepEqual(await early.json(), { error: "not_started", startsAt: NEXT_MONDAY });
  }
  assert.deepEqual(upvotes.map((row) => row.voter_id), [ANA], "only the vote saved when scheduling");
  assert.equal((await vote(BETO, "nope")).status, 404);
  assert.equal((await vote(null, "launch-1")).status, 401);

  travel(NEXT_MONDAY);
  const onTime = await vote(BETO, "launch-1");
  assert.equal(onTime.status, 200);
  assert.deepEqual(await onTime.json(), { upvoteCount: 2, voted: true });
  assert.equal(launches[0].upvote_count, 2);
  assert.deepEqual(await (await unvote(BETO, "launch-1")).json(), { upvoteCount: 1, voted: false });
});

test("launching adds the builder's own vote once, and voting again changes nothing", async (t) => {
  const { launch, feed, vote, unvote, upvotes, launches } = setup(t);
  await launch(ANA, "a");
  assert.deepEqual(upvotes.map((row) => [row.project_launch_id, row.voter_id]), [["launch-1", ANA]]);
  assert.equal(launches[0].upvote_count, 1);

  const mine = await (await feed(ANA)).json();
  assert.deepEqual([mine.votedIds, mine.launches[0].upvoteCount], [["launch-1"], 1], "the owner sees it marked");
  assert.deepEqual((await (await feed(BETO)).json()).votedIds, []);

  const again = await vote(ANA, "launch-1");
  assert.deepEqual([again.status, await again.json()], [200, { upvoteCount: 1, voted: true }]);
  assert.equal(upvotes.length, 1);

  assert.equal((await launch(ANA, "a")).status, 409);
  assert.equal(upvotes.length, 1, "a rejected launch adds no vote");
  assert.deepEqual(await (await unvote(ANA, "launch-1")).json(), { upvoteCount: 0, voted: false }, "and it can be taken back");
});

test("a scheduled build keeps its own vote hidden until Monday, then shows it already counted", async (t) => {
  const { launch, feed, quota, vote, upvotes, travel } = setup(t);
  await launch(ANA, "a", "2026-W52");
  assert.equal(upvotes.length, 1);

  travel("2026-12-20T23:59:59.999Z");
  const before = await (await feed(ANA, "?week=2026-W52")).json();
  assert.deepEqual([before.launches, before.votedIds], [[], []]);
  assert.equal((await (await quota(ANA)).json()).nextWeekQuota.launch.upvoteCount, 0);
  assert.equal((await vote(ANA, "launch-1")).status, 403, "the manual vote still waits");

  travel(NEXT_MONDAY);
  const after = await (await feed(ANA)).json();
  assert.deepEqual([after.launches[0].upvoteCount, after.votedIds], [1, ["launch-1"]]);
});

test("the launch goes through when its own vote cannot be saved", async (t) => {
  const { launch, launches, upvotes } = setup(t, { voteError: { code: "XX000", message: "boom" } });
  const logged = t.mock.method(console, "error", () => {});
  const response = await launch(ANA, "a");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).launchId, "launch-1");
  assert.deepEqual([launches.length, upvotes.length], [1, 0]);
  assert.match(String(logged.mock.calls[0].arguments[0]), /voto propio al postular.*boom/);
});

test("announce_launch on the MCP adds the own vote too", async (t) => {
  const { launches, upvotes, blocks } = setup(t);
  const project = { ...blocks[0], id: "0f8fad5b-d9cb-469f-a165-70867728950e" };
  blocks.push(project);
  const store = { ...createSupabaseMcpStore(), getProfile: async () => ({ id: ANA, subscription_tier: "pro" }) } as never;
  const result = await announceLaunch(store, ANA, { project_id: project.id });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(upvotes.map((row) => [row.project_launch_id, row.voter_id]), [["launch-1", ANA]]);
  assert.equal(launches[0].upvote_count, 1);
});

test("the own vote backfill finds what is missing, skips closed weeks by default and can run twice", async (t) => {
  const old = (id: string, user_id: string, launch_week: string): Launch =>
    ({ id, block_id: `${user_id}-a`, user_id, launch_week, launched_at: WEDNESDAY, upvote_count: 0 });
  const { launches, upvotes } = setup(t, { launches: [old("closed", ANA, "2026-W50"), old("open", ANA, "2026-W51"), old("voted", BETO, "2026-W51")] });
  upvotes.push({ project_launch_id: "voted", voter_id: BETO }, { project_launch_id: "open", voter_id: BETO });
  const db = createServiceRoleClient();
  const ids = async (options?: { all: boolean }) => (await findMissingOwnVotes(db, options)).map((row) => row.id);

  assert.deepEqual(await ids(), ["open"]);
  assert.deepEqual(await ids({ all: true }), ["closed", "open"]);
  assert.equal(upvotes.length, 2, "looking writes nothing");

  const [open] = await findMissingOwnVotes(db);
  assert.equal(await applyOwnVote(db, open), 2);
  assert.equal(await applyOwnVote(db, open), 2);
  assert.equal(launches[1].upvote_count, 2);
  assert.deepEqual(await ids(), []);
});

test("the quota endpoint and the feed tell the UI about both slots", async (t) => {
  const { launch, quota, feed } = setup(t);
  assert.equal((await quota(null)).status, 401);
  const anonymous = await (await feed(null)).json();
  assert.equal("weeklyQuota" in anonymous || "nextWeekQuota" in anonymous, false);

  const free = {
    used: 0, limit: 1, launchWeek: "2026-W51", startsAt: "2026-12-14T00:00:00.000Z",
    blockedBy: null, nextAvailableAt: null, existingLaunchId: null,
  };
  const nextFree = { ...free, launchWeek: "2026-W52", startsAt: NEXT_MONDAY };
  assert.deepEqual(await (await quota(ANA)).json(), {
    isPro: true,
    weeklyQuota: { ...free, launch: null },
    nextWeekQuota: { ...nextFree, launch: null },
    launchedBlockIds: [],
  });

  await launch(ANA, "a");
  const used = { ...free, used: 1, blockedBy: "weekly_limit", nextAvailableAt: NEXT_MONDAY, existingLaunchId: "launch-1" };
  const slotLaunch = (n: string, extra: object) => ({
    title: n, link: `https://${n}.dev`, faviconUrl: `https://www.google.com/s2/favicons?domain=${n}.dev&sz=128`, upvoteCount: 1, ...extra,
  });
  assert.deepEqual(await (await quota(ANA)).json(), {
    isPro: true,
    weeklyQuota: { ...used, launch: slotLaunch("a", { id: "launch-1", scheduledFor: null }) },
    nextWeekQuota: { ...nextFree, launch: null },
    launchedBlockIds: [`${ANA}-a`],
  });
  const mine = await (await feed(ANA)).json();
  assert.deepEqual([mine.weeklyQuota, mine.nextWeekQuota], [used, nextFree]);
  assert.deepEqual((await (await feed(BETO)).json()).weeklyQuota, free);

  await launch(ANA, "b", "2026-W52");
  const both = await (await quota(ANA)).json();
  assert.deepEqual(both.nextWeekQuota.launch, slotLaunch("b", { id: "launch-2", scheduledFor: NEXT_MONDAY, upvoteCount: 0 }), "the owner sees it, marked as scheduled");
  assert.equal(both.weeklyQuota.nextAvailableAt, "2026-12-28T00:00:00.000Z");
});

test("the quota endpoint warns a Free builder about the monthly cap before POST rejects it", async (t) => {
  const { launch, quota, travel } = setup(t, { pro: [] });
  await launch(ANA, "a");
  travel(NEXT_MONDAY); // semana libre, mes usado
  const status = await (await quota(ANA)).json();
  assert.equal(status.weeklyQuota.blockedBy, "monthly_limit");
  assert.equal(status.weeklyQuota.nextAvailableAt, "2027-01-01T00:00:00.000Z");
  assert.equal(status.weeklyQuota.launch.title, "a");
  assert.equal(status.weeklyQuota.used, 0);
  assert.equal((await launch(ANA, "b")).status, 403);

  travel(status.weeklyQuota.nextAvailableAt);
  assert.equal((await (await quota(ANA)).json()).weeklyQuota.blockedBy, null);
});

test("launching stores the product favicon only when the project has none", async (t) => {
  const { launch, blocks } = setup(t);
  const dataOf = (user: string) => blocks.find((block) => block.id === `${user}-a`)!.data;
  dataOf(BETO).faviconUrl = "https://a.dev/logo.png";
  await launch(ANA, "a");
  await launch(BETO, "a");
  assert.deepEqual(dataOf(ANA), {
    title: "a", link: "https://a.dev", faviconUrl: "https://www.google.com/s2/favicons?domain=a.dev&sz=128",
  });
  assert.equal(dataOf(BETO).faviconUrl, "https://a.dev/logo.png");
});

test("launching saves the logo found on the site without losing edits made meanwhile", async (t) => {
  const { blocks } = setup(t);
  const block = blocks[0];
  const logo = "https://a.dev/logo.png#hv-logo=512";
  const result = await createLaunch(block.id, ANA, "2026-W51", true, async (link, userId) => {
    assert.deepEqual([link, userId], ["https://a.dev", ANA]);
    block.data = { ...block.data, title: "Editado" };
    return logo;
  });
  assert.equal(result.ok, true);
  assert.deepEqual(block.data, { title: "Editado", link: "https://a.dev", faviconUrl: logo });
});

test("launching goes through when the logo lookup breaks, and never touches a stored one", async (t) => {
  const { blocks } = setup(t);
  t.mock.method(console, "error", () => {});
  const broken = await createLaunch(blocks[0].id, ANA, "2026-W51", true, async () => { throw new Error("boom"); });
  assert.equal(broken.ok, true);

  const stored = "https://db.supabase.co/storage/v1/object/public/assets/u/launch-logos/abc123-256.png";
  blocks[2].data.faviconUrl = stored;
  const kept = await createLaunch(blocks[2].id, BETO, "2026-W51", true, async () => assert.fail("no hace falta buscarlo"));
  assert.equal(kept.ok, true);
  assert.equal(blocks[2].data.faviconUrl, stored);
});

test("the feed resolves a favicon for every product, whatever its image mode", async (t) => {
  const { launch, feed, blocks } = setup(t);
  await launch(ANA, "a");
  Object.assign(blocks[0].data, { imageMode: "og", imageUrl: "https://a.dev/og.png", faviconUrl: "" });
  const [item] = (await (await feed(null)).json()).launches;
  assert.equal(item.imageUrl, "https://a.dev/og.png");
  assert.equal(item.faviconUrl, "https://www.google.com/s2/favicons?domain=a.dev&sz=128");
});
