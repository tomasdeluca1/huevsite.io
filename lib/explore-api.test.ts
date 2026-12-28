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

async function explore(t: TestContext, query: string) {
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
    return Response.json(ROWS, { headers: { "content-range": `0-${ROWS.length}/${ROWS.length}` } });
  });
  const req = new NextRequest(`http://localhost/api/explore${query}`);
  const response = await RequestAsyncStorageWrapper.wrap(requestAsyncStorage, { req }, () => GET(req));
  const body = await response.json();
  return { status: response.status, body, queries, names: body.profiles?.map((p: { username: string }) => p.username) };
}

test("an old ?gender= link is ignored and lists everyone", async (t) => {
  for (const value of ["male", "female", "otro"]) {
    const { status, body, queries, names } = await explore(t, `?gender=${value}`);
    assert.equal(status, 200);
    assert.deepEqual(names, ["ana", "beto", "caro"]);
    assert.equal(queries.length, 1);
    assert.equal(queries[0].has("gender"), false);
    assert.equal("genderUnavailable" in body, false);
  }
});

test("country, search, sort and paging still reach the query", async (t) => {
  const { queries } = await explore(t, "?gender=male&country=AR&q=beto&sort=followers");
  assert.equal(queries.length, 1);
  assert.equal(queries[0].get("country"), "in.(AR)");
  assert.match(queries[0].get("or") || "", /beto/);
  assert.match(queries[0].get("order") || "", /followers_count/);

  const { queries: [second] } = await explore(t, "?page=1&limit=24");
  assert.equal(second.get("offset"), "24");
  assert.equal(second.get("limit"), "24");
});
