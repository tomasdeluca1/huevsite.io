import assert from "node:assert/strict";
import test from "node:test";
import { winnerAnnouncementPosts } from "./bdls-announcement";
import { xWeightedLength } from "./avances-builders";
import { MAX_ATTEMPTS, publishSocial, retryFailedDeliveries, type SocialPayload } from "./social-deliveries";
import { createServiceRoleClient } from "./supabase/service-role";
import { CHANNELS, bufferOk, fakeBackend, httpError } from "./test-support/fake-backend";

const NOW = "2026-12-28T03:05:00.000Z";
const DAY = 24 * 60 * 60 * 1000;
const payload = (text: string): SocialPayload => ({
  text,
  imageUrl: "https://huevsite.io/api/og/ana",
  imageAlt: "Perfil de Ana",
});
const posts = { x: payload("para x"), linkedin: payload("para linkedin"), instagram: payload("para ig") };
const publish = (allowUntracked = true) =>
  publishSocial(createServiceRoleClient(), { kind: "bdls_announcement", entityId: "2026-W52:ana", posts, allowUntracked });
const retry = () => retryFailedDeliveries(createServiceRoleClient(), new Date());

test("publica en las tres redes con imagen y deja una fila por red", async (t) => {
  const state = fakeBackend(t, { now: NOW });
  const results = await publish();
  assert.deepEqual(Object.values(results).map((r) => r.status), ["sent", "sent", "sent"]);
  assert.deepEqual(state.posts.map((p) => p.channelId).sort(), Object.values(CHANNELS).sort());
  assert.ok(state.posts.every((p) => p.imageUrl === posts.x.imageUrl));
  assert.ok(state.posts.find((p) => p.channelId === CHANNELS.instagram)?.metadata);
  const [row] = state.rows("social_post_deliveries");
  assert.equal(row.status, "sent");
  assert.equal(row.post_id, "buffer-post");
  assert.equal(row.attempts, 1);
  assert.equal(row.sent_at, NOW);
  assert.deepEqual(row.payload, posts[row.network as "x"]);
});

test("lo que ya salió no se repite, ni en otra corrida ni en dos a la vez", async (t) => {
  const state = fakeBackend(t, { now: NOW });
  await Promise.all([publish(), publish()]);
  assert.equal(state.posts.length, 3);
  state.advance(DAY);
  const again = await publish();
  assert.deepEqual(again.x, { status: "skipped", reason: "already_sent" });
  assert.deepEqual((await retry()).retried, []);
  assert.equal(state.posts.length, 3);
});

test("si falla X, LinkedIn e Instagram salen igual y queda el status exacto", async (t) => {
  const state = fakeBackend(t, { now: NOW });
  state.buffer = (channel) => (channel === CHANNELS.x ? httpError(429, "Bearer buffer-test-key limit") : bufferOk());
  const results = await publish();
  assert.equal(results.x.status, "failed");
  assert.equal(results.linkedin.status, "sent");
  assert.equal(results.instagram.status, "sent");
  const row = state.rows("social_post_deliveries").find((r) => r.network === "x")!;
  assert.equal(row.status, "failed");
  assert.equal(row.last_http_status, 429);
  assert.match(row.last_error, /^http_429/);
  assert.doesNotMatch(row.last_error, /buffer-test-key/);
  assert.deepEqual(state.alerts().map((m) => m.subject), ["Falla técnica: BDLS · anuncio del ganador (buffer:x, 429)"]);
});

test("un error de GraphQL con 200 y una caída de red también son fallas", async (t) => {
  const state = fakeBackend(t, { now: NOW });
  state.buffer = (channel) => {
    if (channel === CHANNELS.x) return Response.json({ data: { createPost: { message: "channel disconnected" } } });
    if (channel === CHANNELS.linkedin) throw new TypeError("fetch failed");
    return bufferOk();
  };
  const results = await publish();
  assert.deepEqual(results.x, { status: "failed", error: "channel disconnected", httpStatus: 200 });
  assert.deepEqual(results.linkedin, { status: "failed", error: "fetch failed", httpStatus: null });
  assert.equal(state.alerts().length, 2);
});

test("el reintento usa el contenido guardado y cierra la fila cuando sale", async (t) => {
  const state = fakeBackend(t, { now: NOW });
  state.buffer = (channel) => (channel === CHANNELS.x ? httpError(500) : bufferOk());
  await publish();
  assert.deepEqual((await retry()).retried, [], "recién falló: espera");

  state.advance(16 * 60 * 60 * 1000);
  state.buffer = bufferOk;
  const { retried } = await retry();
  assert.deepEqual(retried.map((r) => [r.network, r.result.status]), [["x", "sent"]]);
  assert.equal(state.posts.at(-1)?.text, "para x");
  const row = state.rows("social_post_deliveries").find((r) => r.network === "x")!;
  assert.equal(row.status, "sent");
  assert.equal(row.attempts, 2);
  assert.equal(row.last_error, null);
  assert.equal(row.last_http_status, null);
});

test(`después de ${MAX_ATTEMPTS} intentos no se insiste más`, async (t) => {
  const state = fakeBackend(t, { now: NOW, env: { BUFFER_LINKEDIN_CHANNEL_ID: undefined, BUFFER_IG_CHANNEL_ID: undefined } });
  state.buffer = () => httpError(403);
  await publish();
  for (let i = 0; i < 5; i++) {
    state.advance(DAY);
    await retry();
  }
  assert.equal(state.posts.length, MAX_ATTEMPTS);
  assert.deepEqual((await publish()).x, { status: "skipped", reason: "exhausted" });
  assert.equal(state.posts.length, MAX_ATTEMPTS);
});

test("una corrida cortada a mitad del envío no se reintenta y avisa una vez", async (t) => {
  const state = fakeBackend(t, { now: NOW });
  await publish();
  const row = state.rows("social_post_deliveries")[0];
  Object.assign(row, { status: "failed", last_error: "in_progress", post_id: null });
  assert.equal((await publish())[row.network as "x"].status, "skipped");
  state.advance(DAY);
  await retry();
  await retry();
  assert.equal(state.posts.length, 3);
  assert.equal(row.last_error, "outcome_unknown");
  assert.equal(state.alerts().length, 1);
});

test("una red sin canal se saltea sin alertar, y sale si después se configura", async (t) => {
  const state = fakeBackend(t, { now: NOW, env: { BUFFER_IG_CHANNEL_ID: undefined } });
  assert.deepEqual((await publish()).instagram, { status: "skipped", reason: "not_configured" });
  assert.equal(state.rows("social_post_deliveries").find((r) => r.network === "instagram")?.status, "skipped");
  assert.equal(state.alerts().length, 0);
  process.env.BUFFER_IG_CHANNEL_ID = CHANNELS.instagram;
  assert.equal((await publish()).instagram.status, "sent");
  assert.equal(state.posts.length, 3);
});

test("sin la tabla publica igual la primera vez, y no en una repetición", async (t) => {
  const state = fakeBackend(t, { now: NOW, missingTables: ["social_post_deliveries"] });
  assert.equal((await publish()).x.status, "sent");
  assert.equal(state.posts.length, 3);
  assert.deepEqual((await publish(false)).x, { status: "skipped", reason: "untracked" });
  assert.equal(state.posts.length, 3);
  assert.deepEqual(await retry(), { retried: [] });
});

test("el anuncio lleva perfil e imagen, y resigna el podio si no entra en X", () => {
  const input = {
    username: "ana", name: "Ana", week: "2026-W52",
    finalists: [{ username: "beto", count: 2 }, { username: "caro", count: 1 }],
    mentions: { ana: "@ana_x", beto: "https://huevsite.io/beto" },
  };
  const { x, linkedin } = winnerAnnouncementPosts(input);
  assert.match(x.text, /@ana_x \(Ana\)/);
  assert.match(x.text, /https:\/\/huevsite\.io\/ana/);
  assert.match(x.text, /🥈 beto \(2 votos\)\n🥉 caro \(1 voto\)/);
  assert.equal(x.imageUrl, "https://huevsite.io/api/og/ana");
  assert.doesNotMatch(linkedin.text, /@/);

  const long = winnerAnnouncementPosts({
    ...input,
    finalists: ["a", "b", "c"].map((c) => ({ username: c.repeat(40), count: 1 })),
  });
  assert.ok(xWeightedLength(long.x.text) <= 280);
  assert.doesNotMatch(long.x.text, /podio/);
  assert.match(long.linkedin.text, /podio/);
});
