import assert from "node:assert/strict";
import test from "node:test";
import type { ErrorEvent } from "@sentry/nextjs";
import { apiTags, beforeSend, beforeSendTransaction, scrubUrl } from "./sentry-scrub";

const error = (event: Partial<ErrorEvent>) => beforeSend({ type: undefined, ...event })!;

test("API tags carry route, method and status, and mark only 401 and 403 as auth errors", () => {
  assert.deepEqual(apiTags({ route: "/api/public/profile/ana?x=1", method: "patch", status: 401 }), {
    "api.route": "/api/public/profile/[username]",
    "api.method": "PATCH",
    "api.status": 401,
    "http.status_code": 401,
    "api.auth_error": true,
  });
  assert.equal(apiTags({ route: "/api/blocks", method: "GET", status: 403 })["api.auth_error"], true);
  assert.equal("api.auth_error" in apiTags({ route: "/api/blocks", method: "GET", status: 500 }), false);
});

test("personal data and secrets do not leave with an error", () => {
  const event = error({
    server_name: "host-1",
    user: { id: "user-1", email: "ana@example.com", username: "anabuilds", ip_address: "10.1.2.3", geo: { city: "Rosario" } },
    request: {
      url: "https://huevsite.io/anabuilds?token=s3cr3t",
      method: "POST",
      query_string: "token=s3cr3t",
      cookies: { "sb-auth": "s3cr3t" },
      data: { email: "ana@example.com" },
      headers: { Authorization: "Bearer s3cr3t-value", Cookie: "sb=s3cr3t", "X-Forwarded-For": "10.1.2.3", "User-Agent": "Firefox" },
    },
    message: "no pude avisar a ana@example.com",
    extra: { email: "ana@example.com", profile: { full_name: "Ana", username: "anabuilds", id: "user-1" }, apiKey: "s3cr3t" },
    tags: { username: "anabuilds", "api.route": "/api/blocks" },
    contexts: { browser: { name: "Firefox" }, checkout: { name: "Ana", plan: "pro" } },
    breadcrumbs: [
      { category: "fetch", data: { url: "/api/public/profile/anabuilds?token=s3cr3t", status_code: 500 } },
      { category: "navigation", data: { from: "/anabuilds", to: "/dashboard?code=s3cr3t" } },
      { category: "http", data: { url: "https://api.github.com/users/anabuilds", "http.query": "token=s3cr3t" } },
    ],
    exception: {
      values: [{
        type: "Error",
        value: 'Key (username)=(anabuilds) already exists. GET https://x.supabase.co/rest/v1/profiles?email=eq.ana%40example.com',
        stacktrace: { frames: [{ filename: "https://huevsite.io/anabuilds", vars: { email: "ana@example.com" } }] },
      }],
    },
  });

  const sent = JSON.stringify(event);
  for (const leak of ["ana@", "ana%40", "anabuilds", "s3cr3t", "10.1.2.3", "Rosario", "host-1", '"Ana"']) {
    assert.equal(sent.includes(leak), false, `${leak} in ${sent}`);
  }
  assert.deepEqual(event.user, { id: "user-1" });
  assert.deepEqual(event.request, { method: "POST", url: "https://huevsite.io/[username]", headers: { "User-Agent": "Firefox" } });
  // Lo que sirve para depurar queda.
  assert.deepEqual(event.contexts, { browser: { name: "Firefox" }, checkout: { plan: "pro" } });
  assert.equal(event.breadcrumbs?.[0].data?.status_code, 500);
  assert.match(event.exception!.values![0].value!, /x\.supabase\.co\/rest\/v1\/profiles$/);
});

test("transactions go through the same filter", () => {
  const event = beforeSendTransaction({
    type: "transaction",
    transaction: "GET /anabuilds?token=s3cr3t",
    user: { email: "ana@example.com" },
    spans: [{
      span_id: "1", trace_id: "2", start_timestamp: 0,
      description: "GET https://x.supabase.co/rest/v1/profiles?username=eq.anabuilds",
      data: { "url.query": "username=eq.anabuilds", "http.url": "https://huevsite.io/anabuilds" } as never,
    }],
  } as never)!;
  assert.equal(event.transaction, "GET /[username]");
  assert.doesNotMatch(JSON.stringify(event), /anabuilds|s3cr3t|ana@/);
});

test("an exception that escaped a route handler is tagged as its 500", () => {
  const exception = { values: [{ type: "Error", value: "boom", mechanism: { type: "auto.function.nextjs.route_handler", handled: false } }] };
  assert.deepEqual(error({ transaction: "POST /api/blocks/[id]", exception }).tags, {
    "api.route": "/api/blocks/[id]", "api.method": "POST", "api.status": 500, "http.status_code": 500,
  });
  // Un error de página no es un error de API.
  assert.equal(error({ transaction: "Page Server Component (/[username])", exception }).tags, undefined);
});

test("an event that cannot be filtered is dropped", () => {
  const broken = { type: undefined, get user(): never { throw new Error("broken"); } } as unknown as ErrorEvent;
  assert.equal(beforeSend(broken), null);
});

test("URLs keep the host, and the path only when it cannot name a person", () => {
  assert.equal(scrubUrl("https://user:pass@api.github.com/users/ana?x=1"), "https://api.github.com");
  assert.equal(scrubUrl("https://huevsite.io/_next/static/chunks/1.js?v=2"), "https://huevsite.io/_next/static/chunks/1.js");
});
