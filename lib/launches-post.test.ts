import "next/dist/server/node-environment";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { requestAsyncStorage } from "next/dist/client/components/request-async-storage.external";
import { RequestAsyncStorageWrapper } from "next/dist/server/async-storage/request-async-storage-wrapper";
import { NextRequest } from "next/server";
import { GET as GET_FEED, POST } from "@/app/api/launches/route";
import { GET as GET_QUOTA } from "@/app/api/launches/quota/route";
import { currentLaunchWeek } from "@/lib/launch-week";

// El camino entero (ruta + servicio) contra un PostgREST mínimo en memoria.

const ANA = "f3eb3815-eea6-45a3-b981-b3b29a9f0ac2";
const BETO = "7f82fa55-8d26-4ead-89a1-b5a4d71f947b";
const WEDNESDAY = "2026-12-16T15:00:00.000Z"; // 2026-W51
const NEXT_MONDAY = "2026-12-21T00:00:00.000Z"; // 2026-W52

type Launch = { id: string; block_id: string; user_id: string; launch_week: string; launched_at: string };

function setup(t: TestContext, { pro = [ANA, BETO], launches = [] as Launch[] } = {}) {
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: "mock-publishable-key",
    SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key",
  };
  t.after(() => { process.env = env; });
  t.mock.timers.enable({ apis: ["Date"], now: new Date(WEDNESDAY) });

  let viewer: string | null = null;
  const matches = (row: Record<string, unknown>, params: URLSearchParams) =>
    Array.from(params).every(([column, filter]) => {
      if (["select", "limit", "order", "columns"].includes(column)) return true;
      const [, op, value] = /^(\w+)\.(.*)$/.exec(filter)!;
      const cell = String(row[column]);
      if (op === "eq") return cell === value;
      if (op === "gte") return cell >= value;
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
  const tables: Record<string, Record<string, unknown>[]> = {
    project_launches: launches, blocks, profiles, project_upvotes: [], sponsor_bookings: [],
  };

  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === "/auth/v1/user") return Response.json({ id: viewer });
    const table = url.pathname.replace("/rest/v1/", "");
    const rows = tables[table] ?? assert.fail(`Unexpected request: ${url}`);
    if (init?.method === "POST") {
      const row = { id: `launch-${launches.length + 1}`, launched_at: new Date().toISOString(), ...JSON.parse(String(init.body)) };
      rows.push(row);
      return Response.json(row, { status: 201 });
    }
    const found = rows.filter((row) => matches(row, url.searchParams));
    if (init?.method === "PATCH") {
      for (const row of found) Object.assign(row, JSON.parse(String(init.body)));
      return new Response(null, { status: 204 });
    }
    const headers = { "content-range": `0-0/${found.length}` };
    if (init?.method === "HEAD") return new Response(null, { headers });
    const single = new Headers(init?.headers).get("accept")?.includes("vnd.pgrst.object");
    return Response.json(single ? found[0] : found, { headers });
  });

  const run = (as: string | null, handler: (req: NextRequest) => Promise<Response>, body?: unknown) => {
    viewer = as;
    const req = new NextRequest("http://localhost/api/launches", body ? { method: "POST", body: JSON.stringify(body) } : undefined);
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
    launch: (as: string, block: "a" | "b", week?: string) => run(as, POST, { blockId: `${as}-${block}`, week }),
    quota: (as: string | null) => run(as, GET_QUOTA),
    feed: (as: string | null) => run(as, GET_FEED),
    travel: (iso: string) => t.mock.timers.setTime(Date.parse(iso)),
  };
}

test("the first launch of the week goes through", async (t) => {
  const { launch, launches } = setup(t);
  const response = await launch(ANA, "a");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, launchId: "launch-1", week: "2026-W51" });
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

test("the quota endpoint and the feed tell the UI whether the slot is taken", async (t) => {
  const { launch, quota, feed } = setup(t);
  assert.equal((await quota(null)).status, 401);
  assert.equal("weeklyQuota" in (await (await feed(null)).json()), false);

  const free = { used: 0, limit: 1, launchWeek: currentLaunchWeek(), nextAvailableAt: null, existingLaunchId: null };
  assert.deepEqual(await (await quota(ANA)).json(), {
    blockedBy: null, nextAvailableAt: null, existingLaunchId: null, weeklyQuota: free, isPro: true, launch: null, launchedBlockIds: [],
  });

  await launch(ANA, "a");
  const used = { ...free, used: 1, nextAvailableAt: NEXT_MONDAY, existingLaunchId: "launch-1" };
  assert.deepEqual(await (await quota(ANA)).json(), {
    blockedBy: "weekly_limit",
    nextAvailableAt: NEXT_MONDAY,
    existingLaunchId: "launch-1",
    weeklyQuota: used,
    isPro: true,
    launch: {
      id: "launch-1", title: "a", link: "https://a.dev",
      faviconUrl: "https://www.google.com/s2/favicons?domain=a.dev&sz=128", upvoteCount: 0,
    },
    launchedBlockIds: [`${ANA}-a`],
  });
  assert.deepEqual((await (await feed(ANA)).json()).weeklyQuota, used);
  assert.deepEqual((await (await feed(BETO)).json()).weeklyQuota, free);
});

test("the quota endpoint warns a Free builder about the monthly cap before POST rejects it", async (t) => {
  const { launch, quota, travel } = setup(t, { pro: [] });
  await launch(ANA, "a");
  travel(NEXT_MONDAY); // semana libre, mes usado
  const status = await (await quota(ANA)).json();
  assert.equal(status.blockedBy, "monthly_limit");
  assert.equal(status.nextAvailableAt, "2027-01-01T00:00:00.000Z");
  assert.equal(status.launch.title, "a");
  assert.equal(status.weeklyQuota.used, 0);
  assert.equal((await launch(ANA, "b")).status, 403);

  travel(status.nextAvailableAt);
  assert.equal((await (await quota(ANA)).json()).blockedBy, null);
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

test("the feed resolves a favicon for every product, whatever its image mode", async (t) => {
  const { launch, feed, blocks } = setup(t);
  await launch(ANA, "a");
  Object.assign(blocks[0].data, { imageMode: "og", imageUrl: "https://a.dev/og.png", faviconUrl: "" });
  const [item] = (await (await feed(null)).json()).launches;
  assert.equal(item.imageUrl, "https://a.dev/og.png");
  assert.equal(item.faviconUrl, "https://www.google.com/s2/favicons?domain=a.dev&sz=128");
});
