import "next/dist/server/node-environment";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { requestAsyncStorage } from "next/dist/client/components/request-async-storage.external";
import { RequestAsyncStorageWrapper } from "next/dist/server/async-storage/request-async-storage-wrapper";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/explore/route";

const ROWS = [
  { id: "1", username: "ana", name: "Ana", gender: "female" },
  { id: "2", username: "beto", name: "Beto", gender: "male" },
  { id: "3", username: "caro", name: "Caro", gender: null },
];

/** migrated = false: PostgREST responde como si profiles_explore no tuviera gender. */
async function explore(t: TestContext, query: string, { migrated = true } = {}) {
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: "mock-publishable-key",
  };
  t.after(() => { process.env = env; });
  const queries: URLSearchParams[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === "/rest/v1/profiles") return Response.json([]);
    assert.equal(url.pathname, "/rest/v1/profiles_explore");
    queries.push(url.searchParams);
    const filter = url.searchParams.get("gender");
    if (filter && !migrated) {
      return Response.json({ code: "42703", message: "column profiles_explore.gender does not exist" }, { status: 400 });
    }
    const rows = filter ? ROWS.filter((row) => `eq.${row.gender}` === filter) : ROWS;
    return Response.json(rows, { headers: { "content-range": `0-${rows.length}/${rows.length}` } });
  });
  const req = new NextRequest(`http://localhost/api/explore${query}`);
  const response = await RequestAsyncStorageWrapper.wrap(requestAsyncStorage, { req }, () => GET(req));
  const body = await response.json();
  return { status: response.status, body, queries, names: body.profiles?.map((p: { username: string }) => p.username) };
}

test("explore filters by gender", async (t) => {
  const { status, body, names } = await explore(t, "?gender=female");
  assert.equal(status, 200);
  assert.deepEqual(names, ["ana"]);
  assert.equal("genderUnavailable" in body, false);
});

test("gender combines with country, search and sort", async (t) => {
  const { queries } = await explore(t, "?gender=male&country=AR&q=beto&sort=followers");
  assert.equal(queries.length, 1);
  assert.equal(queries[0].get("gender"), "eq.male");
  assert.equal(queries[0].get("country"), "in.(AR)");
  assert.match(queries[0].get("or") || "", /beto/);
  assert.match(queries[0].get("order") || "", /followers_count/);
});

test("an unknown gender shows everyone", async (t) => {
  const { queries, names } = await explore(t, "?gender=otro");
  assert.equal(queries[0].get("gender"), null);
  assert.deepEqual(names, ["ana", "beto", "caro"]);
});

test("without the migration explore keeps working, unfiltered, and says so", async (t) => {
  const { status, body, queries, names } = await explore(t, "?gender=female&country=AR", { migrated: false });
  assert.equal(status, 200);
  assert.equal(body.genderUnavailable, true);
  assert.deepEqual(names, ["ana", "beto", "caro"]);
  assert.equal(queries.length, 2);
  assert.equal(queries[1].get("gender"), null);
  assert.equal(queries[1].get("country"), "in.(AR)");
});
