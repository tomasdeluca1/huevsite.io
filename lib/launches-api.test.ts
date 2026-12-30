import "next/dist/server/node-environment";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { requestAsyncStorage } from "next/dist/client/components/request-async-storage.external";
import { RequestAsyncStorageWrapper } from "next/dist/server/async-storage/request-async-storage-wrapper";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/launches/route";
import { currentLaunchWeek, launchWeekStart, nextLaunchWeek } from "@/lib/launch-week";

const launch = {
  id: "launch",
  block_id: "block",
  user_id: "user",
  upvote_count: 4,
  featured: false,
  launched_at: "2026-11-02T12:00:00.000Z",
  launch_week: "2026-W45",
};

async function getLaunches(t: TestContext, responses: Record<string, Response>, query = "") {
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: "mock-publishable-key",
    SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key",
  };
  t.after(() => { process.env = env; });
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.origin !== "http://supabase.test") {
      return new Response("{}", { status: 200 });
    }
    if (url.pathname === "/rest/v1/sponsor_bookings") {
      const weekStart = launchWeekStart(currentLaunchWeek());
      assert.equal(url.searchParams.get("week_start"), `eq.${weekStart}`);
      assert.equal(url.searchParams.get("status"), "eq.paid");
      return responses[url.pathname] ?? Response.json([]);
    }
    if (url.pathname === "/rest/v1/project_launches") {
      // El feed pide una semana ya empezada; el calendario, solo las semanas.
      const calendar = url.searchParams.get("select") === "launch_week";
      const week = new URLSearchParams(query).get("week") ?? currentLaunchWeek();
      assert.equal(url.searchParams.get("launch_week"), calendar ? `lte.${nextLaunchWeek()}` : `eq.${week}`);
    }
    assert.ok(responses[url.pathname], `Unexpected Supabase request: ${url}`);
    return responses[url.pathname].clone();
  });

  const req = new NextRequest(`http://localhost/api/launches${query}`);
  return RequestAsyncStorageWrapper.wrap(requestAsyncStorage, { req }, () => GET(req));
}

test("launches API returns an error rather than an empty feed when Supabase fails", async (t) => {
  const response = await getLaunches(t, {
    "/rest/v1/project_launches": Response.json({ code: "08006", message: "connection failure" }, { status: 503 }),
  });

  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: "server_error" });
});

test("launches API reports a failed project lookup even when the feed has launches", async (t) => {
  const response = await getLaunches(t, {
    "/rest/v1/project_launches": Response.json([launch]),
    "/rest/v1/blocks": Response.json({ code: "08006", message: "connection failure" }, { status: 503 }),
    "/rest/v1/profiles": Response.json([{ id: launch.user_id }]),
  });

  assert.equal(response.status, 500);
});

test("launches API still returns an empty list after a successful empty query", async (t) => {
  const response = await getLaunches(t, { "/rest/v1/project_launches": Response.json([]) });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.sort, "trending");
  assert.deepEqual(body.launches, []);
  assert.deepEqual(body.votedIds, []);
});

test("launches API returns the current week's paid sponsor even with no launches", async (t) => {
  const sponsor = {
    company_name: "Sponsor",
    website_url: "https://example.test/",
    logo_url: "https://example.test/logo.png",
    tagline: "Build something.",
  };
  const response = await getLaunches(t, {
    "/rest/v1/project_launches": Response.json([]),
    "/rest/v1/sponsor_bookings": Response.json([sponsor]),
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.sponsor, sponsor);
  assert.equal(body.sort, "trending");
});

/** El `sponsor` que devuelve el feed en ese momento, con lo que conteste sponsor_bookings. */
async function featuredAt(t: TestContext, now: string, { query = "", bookings = Response.json([]) } = {}) {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(now) });
  const response = await getLaunches(t, {
    "/rest/v1/project_launches": Response.json([]),
    "/rest/v1/sponsor_bookings": bookings,
  }, query);
  assert.equal(response.status, 200);
  return (await response.json()).sponsor;
}

test("Anti Web Slop is featured from Monday 2026-12-28 until Monday 2027-01-04, UTC", async (t) => {
  for (const [now, name] of [
    ["2026-12-27T23:59:59.999Z", undefined],
    ["2026-12-28T00:00:00.000Z", "Anti Web Slop"],
    ["2026-12-30T12:00:00.000Z", "Anti Web Slop"],
    ["2027-01-03T23:59:59.999Z", "Anti Web Slop"],
    ["2027-01-04T00:00:00.000Z", undefined],
  ] as const) {
    await t.test(now, async (t) => assert.equal((await featuredAt(t, now))?.company_name, name));
  }
});

test("Anti Web Slop only shows while looking at its own week", async (t) => {
  for (const [now, query] of [
    ["2026-12-30T12:00:00.000Z", "?week=2026-W52"],
    ["2027-01-05T12:00:00.000Z", "?week=2026-W53"],
  ]) {
    await t.test(`${query} at ${now}`, async (t) => assert.equal(await featuredAt(t, now, { query }), undefined));
  }
});

test("a paid booking wins over Anti Web Slop, and a failed lookup never shows it instead", async (t) => {
  const now = "2026-12-30T12:00:00.000Z";
  const paid = { company_name: "Acme", website_url: "https://acme.test/", logo_url: "https://acme.test/logo.png", tagline: "Build." };
  await t.test("paid", async (t) => assert.deepEqual(await featuredAt(t, now, { bookings: Response.json([paid]) }), paid));
  await t.test("failed", async (t) => {
    const logged = t.mock.method(console, "error", () => {});
    const bookings = Response.json({ code: "08006", message: "connection failure" }, { status: 500 });
    assert.equal(await featuredAt(t, now, { bookings }), undefined);
    assert.match(String(logged.mock.calls[0]?.arguments[0]), /sponsor lookup failed/);
  });
});

test("launches API honors sort=top and sort=new within the current week", async (t) => {
  const older = { ...launch, id: "older", upvote_count: 9, launched_at: "2026-10-01T00:00:00.000Z" };
  const newer = { ...launch, id: "newer", block_id: "block-2", upvote_count: 2, launched_at: "2026-12-20T00:00:00.000Z" };
  const blocks = [
    { id: "block", data: { title: "Older", link: "https://older.test" } },
    { id: "block-2", data: { title: "Newer", link: "https://newer.test" } },
  ];
  const profiles = [{ id: "user", username: "ada", name: "Ada", image: null, subscription_tier: "free", builder_score: 10 }];

  const top = await getLaunches(
    t,
    {
      "/rest/v1/project_launches": Response.json([newer, older]),
      "/rest/v1/blocks": Response.json(blocks),
      "/rest/v1/profiles": Response.json(profiles),
    },
    "?sort=top",
  );
  assert.equal(top.status, 200);
  const topBody = await top.json();
  assert.equal(topBody.sort, "top");
  assert.deepEqual(
    topBody.launches.map((item: { id: string }) => item.id),
    ["older", "newer"],
  );

  const recent = await getLaunches(
    t,
    {
      "/rest/v1/project_launches": Response.json([older, newer]),
      "/rest/v1/blocks": Response.json(blocks),
      "/rest/v1/profiles": Response.json(profiles),
    },
    "?sort=new",
  );
  const recentBody = await recent.json();
  assert.equal(recentBody.sort, "new");
  assert.deepEqual(
    recentBody.launches.map((item: { id: string }) => item.id),
    ["newer", "older"],
  );
});
