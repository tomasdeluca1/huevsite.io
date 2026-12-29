import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import * as Sentry from "@sentry/nextjs";
import { NextRequest } from "next/server";
import { POST as REORDER } from "@/app/api/blocks/reorder/route";
import { GET as MCP_GET, POST as MCP_POST } from "@/app/api/mcp/route";
import { POST as OAUTH_TOKEN } from "@/app/api/oauth/token/route";
import {
  API_REPORT_WINDOW_MS,
  captureApiError,
  claimReport,
  reportApiResponse,
  reportCurrentApiResponse,
  shouldReportStatus,
  withApiMonitoring,
} from "./sentry-api";
import { sentryOptions, serverDsn } from "./sentry-options";

const DSN = "https://examplePublicKey@o0.ingest.sentry.io/0";
const KEYS = ["SENTRY_DSN", "NEXT_PUBLIC_SENTRY_DSN"] as const;

function setDsn(t: TestContext, values: Partial<Record<(typeof KEYS)[number], string>>) {
  const previous = KEYS.map((key) => process.env[key]);
  const set = (key: string, value: string | undefined) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  };
  KEYS.forEach((key) => set(key, values[key]));
  t.after(() => KEYS.forEach((key, i) => set(key, previous[i])));
}

// El SDK real, con un transporte en memoria: lo que llega acá es lo que saldría por la red.
const sent: Sentry.ErrorEvent[] = [];
Sentry.init({
  ...sentryOptions(DSN),
  transport: (() => ({
    send: async (envelope: [unknown, unknown[]]) => {
      for (const [header, payload] of envelope[1] as [{ type: string }, Sentry.ErrorEvent][]) {
        if (header.type === "event") sent.push(payload);
      }
      return {};
    },
    flush: async () => true,
  })) as unknown as NonNullable<Sentry.NodeOptions["transport"]>,
});

async function events(run: () => unknown) {
  sent.length = 0;
  await run();
  await Sentry.flush(1000);
  return [...sent];
}

test("without a DSN Sentry is disabled and nothing is reported", async (t) => {
  setDsn(t, {});
  assert.equal(serverDsn(), undefined);
  assert.equal(sentryOptions(serverDsn()).enabled, false);
  const response = Response.json({}, { status: 401 });
  const handler = withApiMonitoring({ route: "/api/sin-dsn", method: "GET" }, async () => response);
  const reported = await events(async () => {
    assert.equal(await handler(), response);
    await captureApiError(new Error("boom"));
    await reportApiResponse(401, { route: "/api/sin-dsn", method: "GET" });
  });
  assert.equal(reported.length, 0);
});

test("the server prefers SENTRY_DSN and falls back to the public one", (t) => {
  setDsn(t, { NEXT_PUBLIC_SENTRY_DSN: "public" });
  assert.equal(serverDsn(), "public");
  process.env.SENTRY_DSN = "private";
  assert.equal(serverDsn(), "private");
  assert.equal(sentryOptions(serverDsn()).enabled, true);
});

test("a 401 response is a tagged warning, and the response is untouched", async (t) => {
  setDsn(t, { SENTRY_DSN: DSN });
  const response = Response.json({ error: "No autenticado" }, { status: 401 });
  const handler = withApiMonitoring({ route: "/api/blocks/[id]", method: "PATCH" }, async (_id: string) => response);
  const [event, ...rest] = await events(async () => assert.equal(await handler("x"), response));
  assert.equal(rest.length, 0);
  assert.equal(event.message, "API 401 PATCH /api/blocks/[id]");
  assert.equal(event.level, "warning");
  assert.deepEqual(event.tags, {
    "api.route": "/api/blocks/[id]", "api.method": "PATCH", "api.status": 401, "http.status_code": 401, "api.auth_error": true,
  });
});

test("a real route reports the error it caught, once", async (t) => {
  setDsn(t, { SENTRY_DSN: DSN });
  t.mock.method(console, "error", () => {});
  // Sin contexto de Next, cookies() tira: la ruta lo atrapa y responde 500 con el error original.
  const [event, ...rest] = await events(async () => {
    const response = await REORDER(new NextRequest("http://localhost/api/blocks/reorder", { method: "POST" }));
    assert.equal(response.status, 500);
  });
  assert.equal(rest.length, 0);
  assert.ok(event.exception?.values?.[0].stacktrace);
  assert.equal(event.tags?.["api.route"], "/api/blocks/reorder");
  assert.equal(event.tags?.["api.status"], 500);
});

test("repeated 401s on a route are throttled and counted", () => {
  assert.equal(claimReport("k", 0), 0);
  assert.equal(claimReport("k", 1), null);
  assert.equal(claimReport("k", API_REPORT_WINDOW_MS - 1), null);
  assert.equal(claimReport("otra", 1), 0);
  assert.equal(claimReport("k", API_REPORT_WINDOW_MS), 2);
});

test("only auth errors and 5xx responses are reported", async (t) => {
  assert.deepEqual([200, 302, 400, 401, 403, 404, 409, 429, 500, 503].filter(shouldReportStatus), [401, 403, 500, 503]);
  setDsn(t, { SENTRY_DSN: DSN });
  const handler = withApiMonitoring({ route: "/api/explore", method: "GET" }, async () => new Response(null, { status: 404 }));
  assert.equal((await events(handler)).length, 0);
  assert.equal((await events(() => reportApiResponse(503, { route: "/api/explore", method: "GET" })))[0].level, "error");
});

test("an exception thrown by the handler still reaches Next", async (t) => {
  setDsn(t, { SENTRY_DSN: DSN });
  const boom = new Error("boom");
  const handler = withApiMonitoring({ route: "/api/explore", method: "GET" }, async (): Promise<Response> => { throw boom; });
  await assert.rejects(handler(), boom);
});

test("getAdminClient reports with the route the SDK wrapper knows", async (t) => {
  setDsn(t, { SENTRY_DSN: DSN });
  const [event] = await events(() =>
    Sentry.withScope(async (scope) => {
      scope.setTransactionName("GET /api/admin/faqs/[id]");
      await reportCurrentApiResponse(401);
    })
  );
  assert.equal(event.tags?.["api.route"], "/api/admin/faqs/[id]");
  assert.equal(event.tags?.["api.auth_error"], true);
});

test("MCP and OAuth token 401s are tagged warnings, same as the other routes", async (t) => {
  setDsn(t, { SENTRY_DSN: DSN });
  const mcp = await events(async () => {
    const response = await MCP_GET(new Request("http://localhost/api/mcp"));
    assert.equal(response.status, 401);
  });
  assert.equal(mcp.length, 1);
  assert.equal(mcp[0].message, "API 401 GET /api/mcp");
  assert.equal(mcp[0].level, "warning");
  assert.deepEqual(mcp[0].tags, {
    "api.route": "/api/mcp", "api.method": "GET", "api.status": 401, "http.status_code": 401, "api.auth_error": true,
  });

  const mcpPost = await events(async () => {
    const response = await MCP_POST(new Request("http://localhost/api/mcp", { method: "POST" }));
    assert.equal(response.status, 401);
  });
  assert.equal(mcpPost[0].message, "API 401 POST /api/mcp");
  assert.equal(mcpPost[0].tags?.["api.auth_error"], true);

  const oauth = await events(async () => {
    const response = await OAUTH_TOKEN(new Request("http://localhost/api/oauth/token", { method: "POST" }));
    assert.equal(response.status, 401);
  });
  assert.equal(oauth.length, 1);
  assert.equal(oauth[0].message, "API 401 POST /api/oauth/token");
  assert.equal(oauth[0].level, "warning");
  assert.deepEqual(oauth[0].tags, {
    "api.route": "/api/oauth/token", "api.method": "POST", "api.status": 401, "http.status_code": 401, "api.auth_error": true,
  });
});

test("MCP and OAuth token 401s stay silent without a DSN", async (t) => {
  setDsn(t, {});
  const reported = await events(async () => {
    assert.equal((await MCP_GET(new Request("http://localhost/api/mcp"))).status, 401);
    assert.equal((await OAUTH_TOKEN(new Request("http://localhost/api/oauth/token", { method: "POST" }))).status, 401);
  });
  assert.equal(reported.length, 0);
});

test("a Supabase error object keeps its code and loses personal data", async (t) => {
  setDsn(t, { SENTRY_DSN: DSN });
  const [event] = await events(() =>
    captureApiError({ code: "23505", message: "ana@example.com ya existe" }, { route: "/api/profile", method: "PATCH" })
  );
  assert.equal(event.exception?.values?.[0].value, "[23505] [email] ya existe");
  assert.equal(event.server_name, undefined);
  assert.equal(event.tags?.["api.status"], 500);
});
