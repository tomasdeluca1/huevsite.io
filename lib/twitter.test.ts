import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

const BUFFER_ENDPOINT = "https://api.buffer.com";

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

function configureBuffer(t: TestContext, opts: { apiKey?: string; channelId?: string } = {}) {
  restoreEnv(t, ["BUFFER_API_KEY", "BUFFER_X_CHANNEL_ID", "TWITTER_API_KEY"]);
  if (opts.apiKey === undefined) delete process.env.BUFFER_API_KEY;
  else process.env.BUFFER_API_KEY = opts.apiKey;
  if (opts.channelId === undefined) delete process.env.BUFFER_X_CHANNEL_ID;
  else process.env.BUFFER_X_CHANNEL_ID = opts.channelId;
  process.env.TWITTER_API_KEY = "legacy-twitter-key-must-not-be-used";
}

test("sendTweet returns null when Buffer X is not configured", async (t) => {
  configureBuffer(t);
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    assert.fail("sendTweet must not call the network without Buffer config");
  });
  const { sendTweet } = await import("./twitter");
  assert.equal(await sendTweet("hola"), null);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("sendTweet returns null when BUFFER_X_CHANNEL_ID is missing", async (t) => {
  configureBuffer(t, { apiKey: "buffer-test-key" });
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    assert.fail("sendTweet must not call the network without BUFFER_X_CHANNEL_ID");
  });
  const { sendTweet } = await import("./twitter");
  assert.equal(await sendTweet("hola"), null);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("sendTweet returns null when BUFFER_API_KEY is missing", async (t) => {
  configureBuffer(t, { channelId: "x-channel-1" });
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    assert.fail("sendTweet must not call the network without BUFFER_API_KEY");
  });
  const { sendTweet } = await import("./twitter");
  assert.equal(await sendTweet("hola"), null);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("sendTweet posts through Buffer and returns { data: { id } }", async (t) => {
  configureBuffer(t, { apiKey: "buffer-test-key", channelId: "x-channel-1" });
  const fetchMock = t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(String(input), BUFFER_ENDPOINT);
    assert.equal(init?.method, "POST");
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("Authorization"), "Bearer buffer-test-key");
    const body = JSON.parse(String(init?.body)) as {
      variables?: { input?: { text?: string; channelId?: string; mode?: string } };
    };
    assert.equal(body.variables?.input?.text, "pieza de X");
    assert.equal(body.variables?.input?.channelId, "x-channel-1");
    assert.equal(body.variables?.input?.mode, "shareNow");
    return Response.json({ data: { createPost: { post: { id: "buffer-post-99" } } } });
  });
  const { sendTweet } = await import("./twitter");
  assert.deepEqual(await sendTweet("pieza de X"), { data: { id: "buffer-post-99" } });
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("sendTweet throws the Buffer error message", async (t) => {
  configureBuffer(t, { apiKey: "buffer-test-key", channelId: "x-channel-1" });
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: { createPost: { message: "channel disconnected" } } })
  );
  const { sendTweet } = await import("./twitter");
  await assert.rejects(() => sendTweet("pieza de X"), (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.equal(error.message, "channel disconnected");
    return true;
  });
});
