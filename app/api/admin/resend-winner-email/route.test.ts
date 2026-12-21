import "next/dist/server/node-environment";
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { requestAsyncStorage } from "next/dist/client/components/request-async-storage.external";
import { RequestAsyncStorageWrapper } from "next/dist/server/async-storage/request-async-storage-wrapper";
import { NextRequest } from "next/server";

function restoreEnv(t: TestContext, keys: string[]) {
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

test("resend-winner-email returns 500 when Resend replies with { error }", async (t) => {
  restoreEnv(t, [
    "RESEND_API_KEY",
    "CRON_SECRET",
    "NEXT_PUBLIC_SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "NEXT_PUBLIC_SITE_URL",
  ]);
  process.env.RESEND_API_KEY = "re_test_winner_email";
  process.env.CRON_SECRET = "cron-test-secret";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://supabase.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "mock-service-role-key";
  process.env.NEXT_PUBLIC_SITE_URL = "https://huevsite.io";

  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));

    if (url.origin === "https://api.resend.com") {
      return Response.json(
        { name: "validation_error", message: "Mailbox unavailable", statusCode: 422 },
        { status: 422 },
      );
    }

    assert.equal(url.origin, "http://supabase.test");

    if (url.pathname === "/rest/v1/showcase_winners") {
      return Response.json([{ user_id: "f3eb3815-eea6-45a3-b981-b3b29a9f0ac2" }]);
    }
    if (url.pathname === "/rest/v1/profiles") {
      return Response.json([{ id: "f3eb3815-eea6-45a3-b981-b3b29a9f0ac2", username: "giannidona", name: "Gianni" }]);
    }
    if (url.pathname === "/auth/v1/admin/users/f3eb3815-eea6-45a3-b981-b3b29a9f0ac2") {
      return Response.json({ id: "f3eb3815-eea6-45a3-b981-b3b29a9f0ac2", email: "gianni@example.test" });
    }
    if (url.pathname === "/rest/v1/builder_interviews" && (init?.method || "GET") === "GET") {
      const accept = new Headers(init?.headers).get("Accept");
      if (accept === "application/vnd.pgrst.object+json") {
        return Response.json(
          { code: "PGRST116", details: "The result contains 0 rows", message: "Cannot coerce the result to a single JSON object" },
          { status: 406 },
        );
      }
      return Response.json([]);
    }
    if (url.pathname === "/rest/v1/builder_interviews" && init?.method === "POST") {
      return Response.json([{ id: "interview-1", token: "tok" }]);
    }

    assert.fail(`Unexpected fetch: ${init?.method || "GET"} ${url}`);
  });

  const { POST } = await import("./route");
  const request = new NextRequest("http://localhost/api/admin/resend-winner-email?week=2026-W51", {
    method: "POST",
    headers: { authorization: "Bearer cron-test-secret" },
  });

  const response = await RequestAsyncStorageWrapper.wrap(
    requestAsyncStorage,
    { req: request },
    () => POST(request),
  );
  const json = await response.json();

  assert.equal(response.status, 500);
  assert.match(JSON.stringify(json), /Mailbox unavailable/);
  assert.notEqual(json.results?.[0]?.sent, true);
});
