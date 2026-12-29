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

// El caso real que se cerró 48 minutos antes de vencer.
const GIANNI: Row = {
  ...ANSWERS,
  builder_username: "giannidona",
  builder_name: "Gianni Dona",
  builder_email: "gianni@example.test",
  invited_at: "2026-12-21T19:48:59.000Z",
  expires_at: "2026-12-28T19:48:58.000Z",
  form_submitted_at: "2026-12-23T12:00:35.000Z",
  builder_review_sent_at: "2026-12-23T12:01:09.000Z",
  winner_reminder_count: 0,
  winner_reminder_sent_at: null,
  winner_reminder_error: null,
};
const NO_FORM: Row = { status: "invited", form_submitted_at: null, builder_review_sent_at: null };
const EARLY_RUN = "2026-12-28T19:00:04.000Z";
const AFTER_EXPIRY = "2026-12-29T19:00:04.000Z";
const DAY_MS = 24 * 60 * 60 * 1000;
const daily = async () => (await runDaily(cronRequest("/api/cron/bdls-followup-alert"))).json();

test("giannidona: no se cierra ni se publica antes de expires_at, y después sale una sola vez", async (t) => {
  const state = setup(t, GIANNI, { now: EARLY_RUN });
  const early = await daily();
  assert.deepEqual([early.closed, early.published, early.notReady], [[], [], []]);
  assert.equal(state.rows("builder_interviews")[0].status, "ready");
  assert.equal(state.rows("blog_posts")[0].is_published, false);
  assert.equal(state.posts.length, 0);

  state.advance(DAY_MS);
  const json = await daily();
  assert.equal(json.success, true);
  assert.deepEqual(json.published, ["giannidona"]);
  assert.deepEqual(json.closed, []);
  const [interview] = state.rows("builder_interviews");
  assert.equal(interview.status, "published");
  assert.equal(interview.closed_reason, "auto_published_no_response");
  assert.equal(interview.closed_at, AFTER_EXPIRY);
  assert.equal(interview.builder_approved_at, null, "no la aprobó el builder");
  const [post_] = state.rows("blog_posts");
  assert.deepEqual([post_.is_published, post_.published_at], [true, AFTER_EXPIRY]);
  assert.deepEqual(state.posts.map((p) => p.text).sort(), ["Caption", "LinkedIn", "Tweet"]);
  assert.deepEqual(state.rows("social_post_deliveries").map((d) => [d.kind, d.entity_id]), Array(3).fill(["bdls_interview", "iv"]));

  state.advance(DAY_MS);
  assert.deepEqual((await daily()).published, []);
  assert.equal(state.posts.length, 3);
  assert.equal(state.alerts().length, 0);
});

test("la nota sin aprobar recibe dos recordatorios, a ~48 h y ~24 h, aunque ya hubo dos del form", async (t) => {
  const reminded = { winner_reminder_count: 2, winner_reminder_sent_at: "2026-12-23T11:00:00.000Z" };
  const state = setup(t, { ...GIANNI, ...reminded }, { now: "2026-12-24T19:00:04.000Z" });
  const sentOn: string[] = [];
  for (let day = 24; day <= 29; day++) {
    // Repetido y a la vez: cada corrida manda como mucho un mail.
    const runs = await Promise.all([daily(), daily()]);
    runs.push(await daily());
    for (const sent of runs.flatMap((run) => run.reminders.sent)) {
      assert.equal(sent.step, "review");
      sentOn.push(`${day}:${sent.reminder}`);
    }
    state.advance(DAY_MS);
  }
  assert.deepEqual(sentOn, ["26:1", "27:2"]);
  assert.equal(state.mails.length, 2);
  for (const mail of state.mails) {
    assert.equal(mail.to, "gianni@example.test");
    assert.ok(mail.html.includes('href="https://huevsite.io/builder-de-la-semana/review/tok"'));
    assert.match(mail.html, /lunes 28 de diciembre a las 16:48/);
    assert.match(mail.html, /se publica igual/);
    assert.doesNotMatch(mail.html, /—/);
  }
  assert.notEqual(state.mails[0].subject, state.mails[1].subject);
  assert.equal(state.rows("builder_interviews")[0].status, "published");
  assert.equal(state.posts.length, 3);
});

test("vencida sin form: se cierra como no_form, sin publicar, anunciar ni alertar", async (t) => {
  // Con un borrador viejo armado desde el perfil tampoco se publica.
  const state = setup(t, { ...GIANNI, ...NO_FORM, status: "ready" }, { now: AFTER_EXPIRY });
  const json = await daily();
  assert.equal(json.success, true);
  assert.deepEqual(json.closed, [{ username: "giannidona", reason: "no_form" }]);
  assert.deepEqual(json.published, []);
  const [interview] = state.rows("builder_interviews");
  assert.deepEqual([interview.status, interview.closed_reason], ["expired", "no_form"]);
  assert.equal(state.rows("blog_posts")[0].is_published, false);
  assert.deepEqual([state.posts.length, state.mails.length], [0, 0]);
  assert.equal(state.rows("ops_alert_cooldowns").length, 0);
});

test("una invitación de 30 días se respeta entera y se procesa al vencer", async (t) => {
  const state = setup(t, IN_REVIEW, { now: "2027-01-26T19:00:00.000Z" });
  assert.deepEqual((await daily()).published, []);
  state.advance(DAY_MS);
  assert.deepEqual((await daily()).published, ["ana"]);
});

test("una nota que venció hace más de una semana no se publica de golpe", async (t) => {
  const state = setup(t, GIANNI, { now: "2027-01-10T19:00:00.000Z" });
  const json = await daily();
  assert.deepEqual([json.published, json.closed, json.notReady], [[], [], []]);
  assert.equal(state.rows("blog_posts")[0].is_published, false);
});

test("vencida con form pero sin nota lista: no publica, alerta y sale en una corrida siguiente", async (t) => {
  for (const pending of [{ status: "generating" }, { status: "submitted" }, { blog_post_id: null }]) {
    await t.test(JSON.stringify(pending), async (t) => {
      const state = setup(t, { ...GIANNI, ...pending }, { now: AFTER_EXPIRY });
      const json = await daily();
      assert.deepEqual([json.notReady, json.published, json.closed], [["giannidona"], [], []]);
      const [interview] = state.rows("builder_interviews");
      assert.equal(interview.status, pending.status ?? "ready");
      assert.equal(state.rows("blog_posts")[0].is_published, false);
      assert.equal(state.posts.length, 0);
      assert.deepEqual(state.alerts().map((m) => m.subject), ["Falla técnica: BDLS · publicación automática (nota, null)"]);

      Object.assign(interview, { status: "ready", blog_post_id: "post" });
      state.advance(DAY_MS);
      assert.deepEqual((await daily()).published, ["giannidona"]);
    });
  }
});

test("con un pedido de cambios sin resolver sale la última versión generada", async (t) => {
  const state = setup(
    t,
    { ...GIANNI, builder_feedback: "cambiá el título", revision_count: 1, generation_error: "timeout" },
    { now: AFTER_EXPIRY }
  );
  assert.deepEqual((await daily()).published, ["giannidona"]);
  assert.equal(state.rows("blog_posts")[0].is_published, true);
});

test("el cron y la aprobación a la vez, o dos crons, publican y anuncian una sola vez", async (t) => {
  await t.test("cron y aprobación", async (t) => {
    const state = setup(t, GIANNI, { now: AFTER_EXPIRY });
    const [json, approval] = await Promise.all([daily(), review(post({ approved: true }), params)]);
    // Gana uno solo: o la publicó el cron o quedó aprobada.
    assert.equal(json.published.length + (approval.status === 200 ? 1 : 0), 1);
    const [interview] = state.rows("builder_interviews");
    assert.equal(interview.status, "published");
    assert.equal(Boolean(interview.builder_approved_at), approval.status === 200);
    assert.equal(state.posts.length, 3);
  });
  await t.test("dos crons", async (t) => {
    const state = setup(t, GIANNI, { now: AFTER_EXPIRY });
    const runs = await Promise.all([daily(), daily()]);
    assert.deepEqual(runs.flatMap((run) => run.published), ["giannidona"]);
    assert.equal(state.posts.length, 3);
  });
});

test("pedir cambios justo cuando el cron publica no la vuelve a borrador", async (t) => {
  for (const revision_count of [0, 2]) {
    await t.test(`ronda ${revision_count + 1}`, async (t) => {
      const state = setup(t, { ...GIANNI, revision_count }, { now: AFTER_EXPIRY });
      const [interview] = state.rows("builder_interviews");
      const backend = globalThis.fetch;
      t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
        // El cron publica entre que la review lee la fila y guarda el pedido.
        if (String(init?.body).includes("builder_feedback")) interview.status = "published";
        return backend(input, init);
      });
      assert.equal((await review(post({ approved: false, feedback: "otra" }), params)).status, 409);
      assert.equal(interview.status, "published");
      assert.equal(state.aiCalls.length, 0);
    });
  }
});

test("si falla el blog la entrevista vuelve a ready, no se anuncia y se reintenta", async (t) => {
  const state = setup(t, GIANNI, { now: AFTER_EXPIRY });
  const [blogPost] = state.rows("blog_posts").splice(0);
  const json = await daily();
  assert.equal(json.success, false);
  assert.deepEqual(json.published, []);
  const [interview] = state.rows("builder_interviews");
  assert.deepEqual([interview.status, interview.closed_at, interview.closed_reason], ["ready", null, null]);
  assert.equal(state.posts.length, 0);
  assert.equal(state.alerts().length, 1);

  state.rows("blog_posts").push(blogPost);
  state.advance(DAY_MS);
  assert.deepEqual((await daily()).published, ["giannidona"]);
  assert.equal(state.posts.length, 3);
});

test("antes de la migración el cierre y la publicación usan solo el estado", async (t) => {
  for (const [interview, status] of [[{ ...GIANNI, ...NO_FORM }, "expired"], [GIANNI, "published"]] as const) {
    await t.test(status, async (t) => {
      const state = setup(t, interview, { now: AFTER_EXPIRY, missingColumns: ["closed_at"] });
      await daily();
      assert.equal(state.rows("builder_interviews")[0].status, status);
      assert.equal(state.rows("blog_posts")[0].is_published, status === "published");
      assert.equal(state.alerts().length, 0);
    });
  }
});

test("abrir el link del form vencido cierra la que no tiene form y no toca la enviada", async (t) => {
  await t.test("sin form", async (t) => {
    const state = setup(t, { ...GIANNI, ...NO_FORM }, { now: AFTER_EXPIRY });
    assert.equal((await submitForm(post(ANSWERS), params)).status, 410);
    assert.equal((await getForm(post(), params)).status, 410);
    const [interview] = state.rows("builder_interviews");
    assert.deepEqual([interview.status, interview.closed_reason], ["expired", "no_form"]);
  });
  await t.test("con form", async (t) => {
    const state = setup(t, GIANNI, { now: AFTER_EXPIRY });
    assert.equal((await getForm(post(), params)).status, 409);
    assert.equal((await getReview(post(), params)).status, 200);
    assert.equal(state.rows("builder_interviews")[0].status, "ready");
    assert.deepEqual((await daily()).published, ["giannidona"]);
  });
});

test("si la IA falla, el form queda para reintentar y la alerta lleva el status", async (t) => {
  const state = setup(t, { status: "invited", blog_post_id: null });
  state.ai = () => new Response("sin crédito", { status: 402 });
  assert.equal((await submitForm(post(ANSWERS), params)).status, 502);
  assert.equal(state.rows("builder_interviews")[0].form_submitted_at, null);
  assert.deepEqual(state.alerts().map((m) => m.subject), ["Falla técnica: BDLS · generación de la nota (openrouter, 402)"]);
});
