import "next/dist/server/node-environment";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { requestAsyncStorage } from "next/dist/client/components/request-async-storage.external";
import { RequestAsyncStorageWrapper } from "next/dist/server/async-storage/request-async-storage-wrapper";
import { NextRequest } from "next/server";
import { DELETE, GET, POST } from "@/app/api/admin/build-winner/route";
import { getAllBuildWinners } from "@/lib/build-winner-service";
import { ADMIN_EMAILS } from "@/lib/constants";

// La ruta y el servicio contra un PostgREST mínimo en memoria.

const ADMIN = "admin@huevsite.test";
const WEEK = "2026-W51";
type Row = Record<string, unknown>;

function setup(t: TestContext, { email = ADMIN, migrated = true, winners = [] as Row[] } = {}) {
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: "mock-publishable-key",
    SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key",
  };
  ADMIN_EMAILS.push(ADMIN);
  t.after(() => { process.env = env; ADMIN_EMAILS.pop(); });
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-23T15:00:00.000Z") }); // 2026-W52

  const launch = (id: string, user_id: string, upvote_count: number, day: string, launch_week = WEEK) => ({
    id, block_id: `block-${id}`, user_id, upvote_count, featured: id === "l1", launched_at: `2026-12-${day}T12:00:00Z`, launch_week,
  });
  const tables: Record<string, Row[]> = {
    project_launches: [launch("l1", "ana", 2, "14"), launch("l2", "beto", 7, "16"), launch("l3", "ana", 7, "15"), launch("l4", "beto", 1, "22", "2026-W52")],
    blocks: ["l1", "l2", "l3", "l4"].map((id) => ({ id: `block-${id}`, data: { title: id, link: `https://${id}.dev`, imageMode: "og" } })),
    profiles: ["ana", "beto"].map((id) => ({ id, username: id, name: id, image: null, builder_score: 0 })),
    build_of_the_week_winners: winners,
  };
  const recomputed: string[] = [];

  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === "/auth/v1/user") return Response.json({ id: "admin", email });
    if (url.pathname === "/rest/v1/rpc/recompute_builder_score") {
      recomputed.push(JSON.parse(String(init?.body)).target_user_id);
      return Response.json(1);
    }
    const table = url.pathname.replace("/rest/v1/", "");
    if (table === "build_of_the_week_winners" && !migrated) {
      return Response.json({ code: "PGRST205", message: "Could not find the table 'public.build_of_the_week_winners' in the schema cache" }, { status: 404 });
    }
    const rows = tables[table] ?? assert.fail(`Unexpected request: ${url}`);
    const matches = (row: Row) => Array.from(url.searchParams).every(([column, filter]) => {
      const [, op, value] = /^(eq|in)\.(.*)$/.exec(filter) ?? [];
      if (!op) return true;
      const cell = String(row[column]);
      return op === "eq" ? cell === value : value.slice(1, -1).split(",").includes(cell);
    });
    if (init?.method === "POST") {
      assert.equal(url.searchParams.get("on_conflict"), "week");
      const row = JSON.parse(String(init.body));
      tables[table] = [...rows.filter((r) => r.week !== row.week), row];
      return new Response(null, { status: 201 });
    }
    if (init?.method === "DELETE") {
      tables[table] = rows.filter((row) => !matches(row));
      return new Response(null, { status: 204 });
    }
    return Response.json(rows.filter(matches));
  });

  const run = (handler: (req: NextRequest) => Promise<Response>, method: string, query = "", body?: unknown) => {
    const req = new NextRequest(`http://localhost/api/admin/build-winner${query}`, {
      method, ...(body ? { body: JSON.stringify(body) } : {}),
    });
    req.cookies.set("sb-supabase-auth-token", JSON.stringify({
      access_token: "mock-access-token", refresh_token: "mock-refresh-token",
      expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: "admin", email },
    }));
    return RequestAsyncStorageWrapper.wrap(requestAsyncStorage, { req }, () => handler(req));
  };
  return { run, recomputed, winners: () => tables.build_of_the_week_winners };
}

const won = (id: string, user_id: string, week = WEEK) => ({ week, project_launch_id: id, user_id });

test("GET lists the last closed week by votes, oldest first on a tie, with its winner", async (t) => {
  const { run } = setup(t, { winners: [won("l2", "beto")] });
  const body = await (await run(GET, "GET")).json();
  assert.equal(body.week, WEEK);
  assert.deepEqual(body.launches.map((l: { id: string }) => l.id), ["l3", "l2", "l1"]);
  assert.match(body.launches[0].faviconUrl, /domain=l3\.dev&sz=128/);
  assert.deepEqual(body.winner, { projectLaunchId: "l2", userId: "beto" });
  assert.deepEqual(body.recentWeeks.slice(0, 2), [{ week: "2026-W52", hasWinner: false }, { week: WEEK, hasWinner: true }]);
});

test("POST saves the launch's author and recomputes only their score", async (t) => {
  const { run, recomputed, winners } = setup(t);
  const response = await run(POST, "POST", "", { week: WEEK, projectLaunchId: "l3" });
  assert.equal(response.status, 200);
  assert.deepEqual(winners(), [{ ...won("l3", "ana"), decided_by: "admin" }]);
  assert.deepEqual(recomputed, ["ana"]);
});

test("replacing the winner recomputes both builders, once if it is the same one", async (t) => {
  const { run, recomputed, winners } = setup(t, { winners: [won("l3", "ana")] });
  await run(POST, "POST", "", { week: WEEK, projectLaunchId: "l1" });
  assert.deepEqual(recomputed, ["ana"]);
  await run(POST, "POST", "", { week: WEEK, projectLaunchId: "l2" });
  assert.deepEqual(recomputed, ["ana", "beto", "ana"]);
  assert.equal(winners().length, 1);
});

test("POST rejects a launch from another week, a future week and unknown launches", async (t) => {
  const { run, winners } = setup(t);
  assert.equal((await run(POST, "POST", "", { week: WEEK, projectLaunchId: "l4" })).status, 400);
  assert.equal((await run(POST, "POST", "", { week: "2026-W53", projectLaunchId: "l4" })).status, 400);
  assert.equal((await run(POST, "POST", "", { week: "2026-W99", projectLaunchId: "l1" })).status, 400);
  assert.equal((await run(POST, "POST", "", { week: WEEK, projectLaunchId: "nope" })).status, 404);
  assert.deepEqual(winners(), []);
});

test("DELETE takes the week from the query or the body and recomputes the previous winner", async (t) => {
  const { run, recomputed, winners } = setup(t, { winners: [won("l3", "ana"), won("l4", "beto", "2026-W52")] });
  assert.equal((await run(DELETE, "DELETE", `?week=${WEEK}`)).status, 200);
  assert.equal((await run(DELETE, "DELETE", "", { week: "2026-W52" })).status, 200);
  assert.deepEqual(winners(), []);
  assert.deepEqual(recomputed, ["ana", "beto"]);
  assert.equal((await run(DELETE, "DELETE")).status, 400);
});

test("a signed-in user who is not an admin never reaches the data", async (t) => {
  const { run, recomputed, winners } = setup(t, { email: "otro@huevsite.test", winners: [won("l3", "ana")] });
  for (const [handler, method] of [[GET, "GET"], [POST, "POST"], [DELETE, "DELETE"]] as const) {
    await assert.rejects(run(handler, method, `?week=${WEEK}`), /NEXT_REDIRECT/);
  }
  assert.equal(winners().length, 1);
  assert.deepEqual(recomputed, []);
});

test("before the migration the list is empty and the admin is told what is missing", async (t) => {
  const { run } = setup(t, { migrated: false });
  assert.deepEqual(await getAllBuildWinners(), []);
  const body = await (await run(GET, "GET")).json();
  assert.equal(body.winnersUnavailable, true);
  assert.equal(body.launches.length, 3);
  const response = await run(POST, "POST", "", { week: WEEK, projectLaunchId: "l3" });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /migración/);
});

test("getAllBuildWinners joins launch, block and author", async (t) => {
  setup(t, { winners: [won("l2", "beto"), won("deleted", "ana", "2026-W50")] });
  assert.deepEqual(await getAllBuildWinners(), [{
    week: WEEK, launchId: "l2", title: "l2", description: "", link: "https://l2.dev",
    faviconUrl: "https://www.google.com/s2/favicons?domain=l2.dev&sz=128",
    upvoteCount: 7, username: "beto", name: "beto", image: null,
  }]);
});
