import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import config from "../vercel.json";
import { GET as runDaily } from "../app/api/cron/bdls-followup-alert/route";
import { GET } from "../app/api/cron/pick-build-winner/route";
import { NextRequest } from "next/server";
import { xWeightedLength } from "./avances-builders";
import { getLatestBuildWinner, lastClosedWeek, rankByVotes } from "./build-winner-service";
import { CHANNELS, bufferOk, cronRequest, fakeBackend, httpError, type Row } from "./test-support/fake-backend";

const WEEK = "2026-W52";
const MONDAY = "2026-12-28T03:05:00.000Z";
const WINNERS = "build_of_the_week_winners";

// auth-js solo acepta uuids.
const userId = (id: string) => `00000000-0000-4000-8000-00000000000${id}`;

const launch = (id: string, votes: number, launched_at = "2026-12-22T12:00:00Z", launch_week = WEEK): Row => ({
  id, block_id: `block-${id}`, user_id: userId(id), upvote_count: votes, featured: false, launched_at, launch_week,
});

function setup(t: TestContext, launches: Row[], extra: Parameters<typeof fakeBackend>[1] = {}) {
  return fakeBackend(t, {
    now: MONDAY,
    ...extra,
    tables: {
      project_launches: launches,
      blocks: launches.map((l) => ({ id: l.block_id, data: { title: `Build ${l.id}`, link: `https://${l.id}.dev` } })),
      profiles: launches.map((l) => ({ id: l.user_id, username: l.id, name: `Autor ${l.id}` })),
      ...extra?.tables,
    },
  });
}

const run = async (path = "/api/cron/pick-build-winner") => {
  const response = await GET(cronRequest(path));
  return { status: response.status, json: await response.json() };
};
const winnerMails = (state: ReturnType<typeof fakeBackend>) => state.mails.filter((m) => m.to.startsWith("0000"));

test("el cron corre los lunes 03:05 UTC y cierra la semana anterior", () => {
  assert.equal(config.crons.find((c) => c.path === "/api/cron/pick-build-winner")?.schedule, "5 3 * * 1");
  assert.equal(lastClosedWeek(new Date(MONDAY)), WEEK);
  assert.equal(lastClosedWeek(new Date("2027-01-04T03:05:00Z")), "2026-W53");
  assert.equal(lastClosedWeek(new Date("2027-01-11T03:05:00Z")), "2027-W01");
});

test("empate: gana el que se lanzó antes, y si también empatan, el id menor", () => {
  const item = (id: string, upvoteCount: number, launchedAt: string) => ({ id, upvoteCount, launchedAt });
  const items = [
    item("d", 5, "2026-12-22T10:00:00Z"),
    item("c", 5, "2026-12-21T10:00:00Z"),
    item("b", 5, "2026-12-21T10:00:00+00:00"),
    item("a", 4, "2026-12-20T10:00:00Z"),
  ];
  assert.deepEqual(rankByVotes(items).map((i) => i.id), ["b", "c", "d", "a"]);
  assert.deepEqual(rankByVotes([...items].reverse()).map((i) => i.id), ["b", "c", "d", "a"]);
});

test("elige, guarda, avisa y publica con la imagen del lanzamiento", async (t) => {
  const state = setup(t, [launch("a", 3), launch("b", 7), launch("c", 99, "2026-12-28T01:00:00Z", "2026-W53")]);
  const { json } = await run();
  assert.equal(json.skipped, false);
  assert.equal(json.created, true);
  assert.deepEqual(json.winner, { launchId: "b", title: "Build b", username: "b", votes: 7 });

  const [row] = state.rows(WINNERS);
  assert.deepEqual([row.week, row.project_launch_id, row.user_id, row.decided_by], [WEEK, "b", userId("b"), "cron"]);
  assert.equal(row.winner_notified_at, MONDAY);

  const [mail] = winnerMails(state);
  assert.equal(mail.to, `${userId("b")}@example.test`);
  assert.match(mail.html, /Build b/);
  assert.match(mail.html, /href="https:\/\/huevsite\.io\/feed\?launch=b"/);

  assert.equal(state.posts.length, 3);
  assert.ok(state.posts.every((p) => p.imageUrl === "https://huevsite.io/api/og/launch/b"));
  assert.ok(state.posts.every((p) => p.text.includes("https://huevsite.io/feed?launch=b")));
  assert.equal(state.alerts().length, 0);
});

test("cierra con los agendados de la semana anterior e ignora los de semanas posteriores", async (t) => {
  const early = "2026-12-21T00:00:00.000Z"; // agendado en la W51: se publicó este lunes
  const state = setup(t, [
    { ...launch("a", 3), scheduled: false },
    { ...launch("b", 8, early), scheduled: true, created_at: "2026-12-17T12:00:00Z" },
    { ...launch("c", 50, "2026-12-28T00:00:00.000Z", "2026-W53"), scheduled: true, created_at: "2026-12-24T12:00:00Z" },
    { ...launch("d", 60, "2027-01-04T00:00:00.000Z", "2027-W01"), scheduled: true },
    { ...launch("e", 70, "2026-12-16T12:00:00Z", "2026-W51"), scheduled: false },
  ]);
  const { json } = await run();
  assert.deepEqual([json.week, json.winner.launchId, json.winner.votes], [WEEK, "b", 8]);

  // El lunes siguiente le toca al que estaba agendado para esa semana.
  state.advance(7 * 24 * 60 * 60 * 1000);
  const next = await run();
  assert.deepEqual([next.json.week, next.json.winner.launchId], ["2026-W53", "c"]);
});

test("un título larguísimo entra en X", async (t) => {
  const state = setup(t, [launch("a", 1)]);
  state.rows("blocks")[0].data.title = "Título ".repeat(80);
  await run();
  assert.ok(xWeightedLength(state.posts.find((p) => p.channelId === CHANNELS.x)!.text) <= 280);
});

for (const [name, launches, reason] of [
  ["sin lanzamientos", [], "no_launches"],
  ["con 0 votos", [launch("a", 0), launch("b", 0)], "no_votes"],
] as const) {
  test(`${name} no guarda, no manda mail y no publica`, async (t) => {
    const state = setup(t, [...launches]);
    const { status, json } = await run();
    assert.equal(status, 200);
    assert.deepEqual(json, { ok: true, skipped: true, week: WEEK, reason });
    assert.deepEqual([state.rows(WINNERS).length, state.mails.length, state.posts.length], [0, 0, 0]);
  });
}

test("repetirlo no duplica ganador, mail ni posts", async (t) => {
  const state = setup(t, [launch("a", 3), launch("b", 2)]);
  await run();
  state.rows("project_launches")[1].upvote_count = 50;
  const { json } = await run();
  assert.deepEqual(json, { ok: true, skipped: true, week: WEEK, reason: "already_completed" });
  await Promise.all([run(), run()]);
  assert.equal(state.rows(WINNERS).length, 1);
  assert.equal(state.rows(WINNERS)[0].project_launch_id, "a");
  assert.equal(state.mails.length, 1);
  assert.equal(state.posts.length, 3);
});

test("si ya eligió un admin, respeta al ganador y completa mail y redes", async (t) => {
  const state = setup(t, [launch("a", 9), launch("b", 1)], {
    tables: { [WINNERS]: [{ week: WEEK, project_launch_id: "b", user_id: userId("b"), decided_by: "admin" }] },
  });
  const { json } = await run();
  assert.equal(json.created, false);
  assert.equal(json.winner.launchId, "b");
  assert.equal(state.rows(WINNERS).length, 1);
  assert.equal(winnerMails(state)[0].to, `${userId("b")}@example.test`);
  assert.equal(state.posts.length, 3);
});

test("si fallan Resend y X, avisa, y el cron diario completa solo lo que faltó", async (t) => {
  const state = setup(t, [launch("a", 3)]);
  const resend = state.resend;
  state.resend = (mail) => (mail.to.startsWith("0000") ? Response.json({ message: "quota", statusCode: 429 }, { status: 429 }) : resend(mail));
  state.buffer = (channel) => (channel === CHANNELS.x ? httpError(402) : bufferOk());
  const { json } = await run();
  assert.equal(json.mail, "failed");
  assert.equal(json.social.linkedin.status, "sent");
  assert.equal(state.rows(WINNERS)[0].winner_notified_at, null);
  assert.deepEqual(state.alerts().map((m) => m.subject).sort(), [
    "Falla técnica: BOTW · anuncio del ganador (buffer:x, 402)",
    "Falla técnica: BOTW · mail al ganador (resend, 429)",
  ]);

  state.resend = resend;
  state.buffer = bufferOk;
  state.advance(16 * 60 * 60 * 1000);
  await runDaily(cronRequest("/api/cron/bdls-followup-alert"));
  await runDaily(cronRequest("/api/cron/bdls-followup-alert"));
  assert.ok(state.rows(WINNERS)[0].winner_notified_at);
  assert.equal(winnerMails(state).length, 2, "uno rechazado y uno enviado");
  assert.equal(state.posts.filter((p) => p.channelId === CHANNELS.x).length, 2);
  assert.equal(state.posts.filter((p) => p.channelId === CHANNELS.linkedin).length, 1);
});

test("antes de la migración nueva elige, avisa y publica una sola vez", async (t) => {
  const state = setup(t, [launch("a", 3)], {
    missingTables: ["social_post_deliveries", "ops_alert_cooldowns"],
    missingColumns: ["winner_notified_at"],
  });
  await run();
  await run();
  assert.equal(state.rows(WINNERS).length, 1);
  assert.equal(winnerMails(state).length, 1);
  assert.equal(state.posts.length, 3);
});

test("sin la tabla de ganadores no rompe y avisa; si falla la base responde 500 y avisa", async (t) => {
  const state = setup(t, [launch("a", 3)], { missingTables: [WINNERS] });
  assert.equal((await run()).json.reason, "missing_table");
  assert.equal(await getLatestBuildWinner(), null);
  assert.equal(state.alerts().length, 1);
  state.missingTables = new Set(["project_launches"]);
  assert.equal((await run()).status, 500);
  assert.equal(state.posts.length, 0);
});

test("pide credenciales y no cierra una semana en curso", async (t) => {
  const state = setup(t, [launch("a", 3)]);
  assert.equal((await GET(new NextRequest("http://localhost/api/cron/pick-build-winner"))).status, 401);
  assert.equal((await GET(new NextRequest("http://localhost/api/cron/pick-build-winner?secret=admin-test-secret"))).status, 200);
  assert.equal((await run("/api/cron/pick-build-winner?week=2026-W53")).status, 400);
  assert.equal((await run("/api/cron/pick-build-winner?week=nope")).status, 400);
  assert.equal(state.rows(WINNERS).length, 1);
});

test("getLatestBuildWinner devuelve el más nuevo", async (t) => {
  setup(t, [launch("a", 3), launch("b", 5)], {
    tables: {
      [WINNERS]: [
        { week: "2026-W51", project_launch_id: "a" },
        { week: WEEK, project_launch_id: "b" },
      ],
    },
  });
  assert.equal((await getLatestBuildWinner())?.title, "Build b");
});
