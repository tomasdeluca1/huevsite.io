import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { safeProps } from "./events";
import { firstSignInAt, trackServer, trackSignup } from "./mixpanel-server";

const USER = "f3eb3815-eea6-45a3-b981-b3b29a9f0ac2";
const KEYS = ["MIXPANEL_TOKEN", "NEXT_PUBLIC_MIXPANEL_TOKEN"] as const;

function setup(t: TestContext, env: Partial<Record<(typeof KEYS)[number], string>> = {}) {
  const previous = KEYS.map((key) => process.env[key]);
  KEYS.forEach((key) => { delete process.env[key]; });
  Object.assign(process.env, env);
  t.after(() => KEYS.forEach((key, i) => {
    if (previous[i] === undefined) delete process.env[key];
    else process.env[key] = previous[i];
  }));
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("1"));
  return {
    fetch,
    payload: (i = 0) => JSON.parse(String((fetch.mock.calls[i].arguments as unknown as [string, RequestInit])[1].body))[0],
  };
}

/** El SDK de navegador de mentira, y la cuenta de cuántas veces se importó. */
function fakeSdk(t: TestContext) {
  const calls: unknown[][] = [];
  const sdk = {
    init: (...args: unknown[]) => calls.push(["init", ...args]),
    track: (...args: unknown[]) => calls.push(["track", ...args]),
    identify: (...args: unknown[]) => calls.push(["identify", ...args]),
  };
  const state = { calls, loads: 0 };
  const file = require.resolve("mixpanel-browser/dist/mixpanel-core.cjs.js");
  const real = require.cache[file];
  require.cache[file] = {
    id: file, filename: file, loaded: true, children: [], paths: [],
    get exports() { state.loads += 1; return sdk; },
  } as unknown as NodeJS.Module;
  t.after(() => {
    if (real) require.cache[file] = real;
    else delete require.cache[file];
  });
  const scope = globalThis as { window?: unknown };
  scope.window = {};
  t.after(() => { delete scope.window; });
  // Cada test arranca con el módulo sin cargar.
  delete require.cache[require.resolve("./mixpanel")];
  return { state, client: require("./mixpanel") as typeof import("./mixpanel") };
}

const vote = { contest: "builders_hunt", launch_id: "launch-1", week: "2026-W53" } as const;

test("without a token the server sends nothing", (t) => {
  const { fetch } = setup(t);
  trackServer("vote_cast", USER, vote);
  assert.equal(fetch.mock.callCount(), 0);
});

test("with a token the server sends the event with its props and the internal id", (t) => {
  const { fetch, payload } = setup(t, { NEXT_PUBLIC_MIXPANEL_TOKEN: "public-token" });
  trackServer("vote_cast", USER, vote);
  const { event, properties } = payload();
  assert.equal(event, "vote_cast");
  assert.equal(typeof properties.time, "number");
  delete properties.time;
  assert.deepEqual(properties, { ...vote, token: "public-token", distinct_id: USER });
  assert.equal(String((fetch.mock.calls[0].arguments as unknown[])[0]), "https://api.mixpanel.com/track?ip=0");

  process.env.MIXPANEL_TOKEN = "server-token";
  trackServer("vote_cast", USER, vote);
  assert.equal(payload(1).properties.token, "server-token");
});

test("a Mixpanel outage never reaches the caller", async (t) => {
  const { fetch } = setup(t, { MIXPANEL_TOKEN: "token" });
  const log = t.mock.method(console, "error", () => {});
  fetch.mock.mockImplementation(async () => { throw new Error("offline"); });
  trackServer("vote_cast", USER, vote);
  await new Promise(setImmediate);
  assert.equal(log.mock.callCount(), 1);
});

test("personal data is dropped even if it gets past the types", (t) => {
  const { payload } = setup(t, { MIXPANEL_TOKEN: "token" });
  const props = {
    ...vote,
    email: "ana@example.com", name: "Ana", username: "ana", full_name: "Ana B", userName: "ana", "display-name": "Ana",
    referrer: "https://huevsite.io/ana", contact: "ana@example.com", token: "stolen", nested: { email: "x" },
  };
  trackServer("vote_cast", USER, props);
  const { properties } = payload();
  assert.equal(properties.token, "token");
  assert.deepEqual(Object.keys(properties).sort(), ["contest", "distinct_id", "launch_id", "time", "token", "week"]);
  assert.deepEqual(safeProps({ scheduled: false, plan: "pro", n: 0, missing: undefined }), { scheduled: false, plan: "pro", n: 0 });
});

test("event names and props are typed", (t) => {
  setup(t);
  // @ts-expect-error evento que no existe
  trackServer("page_view", USER, {});
  // @ts-expect-error falta launch_id
  trackServer("vote_cast", USER, { contest: "builders_hunt", week: "2026-W53" });
  // @ts-expect-error propiedad que no es del evento
  trackServer("signup", USER, { method: "email", email: "ana@example.com" });
});

test("only the first sign-in counts as a signup", (t) => {
  const { fetch, payload } = setup(t, { MIXPANEL_TOKEN: "token" });
  const user = {
    id: USER,
    email: "ana@example.com",
    created_at: "2026-12-27T10:00:00Z", // pidió el magic link
    confirmed_at: "2026-12-29T10:00:00Z", // lo abrió dos días después
    last_sign_in_at: "2026-12-29T10:00:01Z",
    app_metadata: { provider: "email" },
  };
  trackSignup(user);
  trackSignup({ ...user, last_sign_in_at: "2026-12-29T10:02:00Z" });
  trackSignup({ ...user, last_sign_in_at: "2026-12-30T10:00:00Z" });
  assert.equal(fetch.mock.callCount(), 2);
  // Iguales hasta en hora e id: Mixpanel se queda con uno.
  assert.deepEqual(payload(0), payload(1));
  assert.equal(payload().properties.method, "email");
  assert.equal(payload().properties.time, Date.parse(user.confirmed_at));
  assert.equal(payload().properties.$insert_id, USER);
  assert.doesNotMatch(JSON.stringify(payload()), /ana@/);
  assert.equal(firstSignInAt({ id: USER }), null);
});

test("without a token the browser never loads the SDK", async (t) => {
  const { fetch } = setup(t);
  const { state, client } = fakeSdk(t);
  await client.track("vote_cast", vote);
  await client.identify(USER);
  assert.equal(state.loads, 0);
  assert.equal(fetch.mock.callCount(), 0);
});

test("with a token the browser loads the SDK once and tracks safe props", async (t) => {
  setup(t, { NEXT_PUBLIC_MIXPANEL_TOKEN: "public-token" });
  const { state, client } = fakeSdk(t);
  await client.track("vote_cast", { ...vote, email: "ana@example.com" } as typeof vote);
  await client.identify("ana@example.com");
  await client.identify(USER);
  assert.equal(state.loads, 1);
  assert.deepEqual(state.calls.map(([name]) => name), ["init", "track", "identify"]);
  assert.equal(state.calls[0][1], "public-token");
  assert.deepEqual(state.calls[1], ["track", "vote_cast", vote]);
  assert.deepEqual(state.calls[2], ["identify", USER]);
});
