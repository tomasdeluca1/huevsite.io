import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { NextRequest } from "next/server";
import { POST as autoBdls } from "../app/api/admin/auto-bdls-from-profile/route";
import { POST as adminApprove } from "../app/api/admin/builder-interview/[id]/approve/route";
import { POST as adminRegenerate } from "../app/api/admin/builder-interview/[id]/regenerate/route";
import { GET as pickWinner } from "../app/api/admin/pick-winner/route";
import { GET as getForm, POST as submitForm } from "../app/api/builder-interview/[token]/route";
import { GET as getReview, POST as review } from "../app/api/builder-interview/[token]/review/route";
import { GET as runDaily } from "../app/api/cron/bdls-followup-alert/route";
import { CHANNELS, bufferOk, cronRequest, fakeBackend, httpError, type Row } from "./test-support/fake-backend";

// El recorrido de Builder de la Semana sobre las rutas reales.

const ANA = "00000000-0000-4000-8000-00000000000a";
const BETO = "00000000-0000-4000-8000-00000000000b";
const MONDAY = "2026-12-28T03:00:00.000Z";
const WEEK = "2026-W52";
const params = { params: Promise.resolve({ token: "tok", id: "iv" }) };
const ANSWERS = { intro_who_are_you: "Soy Ana", projects_main_project: "Nave" };

const post = (body: unknown = {}) =>
  new NextRequest("http://localhost/x?secret=admin-test-secret", { method: "POST", body: JSON.stringify(body) });

function setup(t: TestContext, interview?: Row, extra: Parameters<typeof fakeBackend>[1] = {}) {
  return fakeBackend(t, {
    now: "2026-12-30T12:00:00.000Z",
    ...extra,
    tables: {
      profiles: [
        { id: ANA, username: "ana", name: "Ana", image: null },
        { id: BETO, username: "beto", name: "Beto", image: null },
      ],
      showcase_nominations: [ANA, ANA, BETO].map((user_id) => ({ user_id, week: WEEK })),
      blog_posts: interview ? [{ id: "post", slug: "nota-ana", is_published: false }] : [],
      builder_interviews: interview
        ? [{
            id: "iv", token: "tok", builder_username: "ana", builder_name: "Ana", builder_email: "ana@example.test",
            status: "ready", invited_at: MONDAY, expires_at: "2027-01-27T03:00:00.000Z", blog_post_id: "post",
            form_submitted_at: null, builder_review_sent_at: null, builder_approved_at: null, revision_count: 0,
            generated_twitter_post: "Tweet", generated_linkedin_post: "LinkedIn", generated_instagram_caption: "Caption",
            generated_blog_markdown: "# Nota",
            ...interview,
          }]
        : [],
    },
  });
}
const IN_REVIEW: Row = {
  ...ANSWERS,
  form_submitted_at: "2026-12-29T12:00:00.000Z",
  builder_review_sent_at: "2026-12-29T12:01:00.000Z",
};

test("el cron del lunes elige, anuncia en las tres redes e invita, sin generar una nota", async (t) => {
  const state = setup(t, undefined, { now: MONDAY });
  const json = await (await pickWinner(cronRequest("/api/admin/pick-winner"))).json();
  assert.deepEqual(json.winners, ["ana"]);
  assert.equal(json.week, WEEK);
  assert.equal(json.results[0].emailSent, true);

  assert.equal(state.posts.length, 3);
  assert.ok(state.posts.every((p) => p.imageUrl === "https://huevsite.io/api/og/ana"));
  assert.ok(state.posts.every((p) => p.text.includes("https://huevsite.io/ana")));
  assert.deepEqual(state.rows("social_post_deliveries").map((r) => [r.kind, r.entity_id]), Array(3).fill(["bdls_announcement", `${WEEK}:${ANA}`]));

  const [interview] = state.rows("builder_interviews");
  assert.equal(interview.status, "invited");
  assert.equal(interview.intro_who_are_you, undefined);
  assert.equal(state.aiCalls.length, 0);
  assert.equal(state.rows("blog_posts").length, 0);

  assert.equal((await pickWinner(cronRequest("/api/admin/pick-winner"))).status, 400);
  assert.equal(state.posts.length, 3);
});

test("si Buffer rechaza X, el resto del lunes sigue y sale una alerta técnica", async (t) => {
  const state = setup(t, undefined, { now: MONDAY });
  state.buffer = (channel) => (channel === CHANNELS.x ? httpError(401) : bufferOk());
  const json = await (await pickWinner(cronRequest("/api/admin/pick-winner"))).json();
  assert.equal(json.results[0].social.x.httpStatus, 401);
  assert.equal(json.results[0].social.linkedin.status, "sent");
  assert.equal(json.results[0].emailSent, true);
  assert.deepEqual(state.alerts().map((m) => m.subject), ["Falla técnica: BDLS · anuncio del ganador (buffer:x, 401)"]);
});

test("una nota armada desde el perfil no se muestra, no se aprueba y no se regenera", async (t) => {
  // Fila del flujo viejo: tiene respuestas sintéticas y borrador, pero nadie envió el form.
  const state = setup(t, { ...ANSWERS });
  assert.equal((await getReview(post(), params)).status, 409);
  assert.equal((await review(post({ approved: true }), params)).status, 409);
  assert.equal((await adminApprove(post(), params)).status, 409);
  assert.equal((await adminRegenerate(post(), params)).status, 400);
  assert.equal(state.rows("blog_posts")[0].is_published, false);
  assert.deepEqual([state.posts.length, state.aiCalls.length], [0, 0]);
});

test("el camino manual rechaza pedir una nota sintética", async (t) => {
  const state = setup(t);
  for (const flag of ["regenerate=1", "force_synthesize=1"]) {
    const url = `http://localhost/x?secret=admin-test-secret&username=ana&week=${WEEK}&${flag}`;
    assert.equal((await autoBdls(new NextRequest(url, { method: "POST" }))).status, 400);
  }
  assert.equal(state.aiCalls.length, 0);
});

test("un admin no puede publicar una nota que el builder no aprobó", async (t) => {
  const state = setup(t, IN_REVIEW);
  assert.equal((await adminApprove(post(), params)).status, 409);
  assert.equal(state.rows("blog_posts")[0].is_published, false);
});

test("un form vacío no llega a la IA; lo que falta va como sin respuesta", async (t) => {
  const state = setup(t, { status: "invited", blog_post_id: null });
  assert.equal((await submitForm(post({ intro_who_are_you: " " }), params)).status, 400);
  assert.equal(state.rows("builder_interviews")[0].form_submitted_at, null);
  assert.equal(state.aiCalls.length, 0);

  assert.equal((await submitForm(post(ANSWERS), params)).status, 200);
  assert.match(state.aiCalls[0], /Soy Ana/);
  assert.match(state.aiCalls[0], /Un consejo para builders: \(sin respuesta\)/);
  assert.equal(state.rows("builder_interviews")[0].status, "ready");
  assert.equal(state.posts.length, 0, "espera la aprobación");
});

test("aprobar publica la nota y la comparte una sola vez", async (t) => {
  const state = setup(t, IN_REVIEW);
  const json = await (await review(post({ approved: true }), params)).json();
  assert.equal(json.published, true);
  assert.equal(state.rows("blog_posts")[0].is_published, true);
  assert.equal(state.rows("builder_interviews")[0].status, "published");
  assert.deepEqual(state.posts.map((p) => p.text).sort(), ["Caption", "LinkedIn", "Tweet"]);

  await review(post({ approved: true }), params);
  assert.equal((await review(post({ approved: false, feedback: "otra" }), params)).status, 409);
  assert.equal(state.posts.length, 3);
  assert.equal(state.rows("blog_posts")[0].is_published, true);
});

test("la 3ª ronda cierra el ciclo sin publicar y sin escribirle a Tomás", async (t) => {
  const state = setup(t, { ...IN_REVIEW, revision_count: 2 });
  const json = await (await review(post({ approved: false, feedback: "otro cambio" }), params)).json();
  assert.equal(json.revisionLimitReached, true);
  const [interview] = state.rows("builder_interviews");
  assert.equal(interview.status, "expired");
  assert.equal(interview.closed_reason, "revision_limit");
  assert.equal(interview.builder_feedback, "otro cambio");
  assert.equal((await review(post({ approved: true }), params)).status, 410);
  assert.equal((await getReview(post(), params)).status, 410);
  assert.equal((await getForm(post(), params)).status, 410);
  assert.deepEqual([state.mails.length, state.posts.length, state.aiCalls.length], [0, 0, 0]);
});

test("un cierre normal del viernes no dispara ninguna alerta", async (t) => {
  const state = setup(t, IN_REVIEW, { now: "2027-01-01T19:00:00.000Z" });
  const json = await (await runDaily(cronRequest("/api/cron/bdls-followup-alert"))).json();
  assert.equal(json.success, true);
  assert.deepEqual(json.closed, [{ username: "ana", reason: "not_approved" }]);
  assert.equal(state.rows("blog_posts")[0].is_published, false);
  assert.equal(state.alerts().length, 0);
  assert.equal(state.mails.length, 0);
  assert.equal(state.rows("ops_alert_cooldowns").length, 0);
});

test("antes de la migración el cierre usa solo el estado", async (t) => {
  const state = setup(t, IN_REVIEW, { now: "2027-01-01T19:00:00.000Z", missingColumns: ["closed_at"] });
  await runDaily(cronRequest("/api/cron/bdls-followup-alert"));
  assert.equal(state.rows("builder_interviews")[0].status, "expired");
  assert.equal(state.alerts().length, 0);
});

test("si la IA falla, el form queda para reintentar y la alerta lleva el status", async (t) => {
  const state = setup(t, { status: "invited", blog_post_id: null });
  state.ai = () => new Response("sin crédito", { status: 402 });
  assert.equal((await submitForm(post(ANSWERS), params)).status, 502);
  assert.equal(state.rows("builder_interviews")[0].form_submitted_at, null);
  assert.deepEqual(state.alerts().map((m) => m.subject), ["Falla técnica: BDLS · generación de la nota (openrouter, 402)"]);
});
