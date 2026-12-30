import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { NextRequest } from "next/server";
import {
  BDLS_WINNER_REMINDER_WEEKDAYS,
  MAX_BDLS_WINNER_REMINDERS,
  nextWinnerReminder,
  type WinnerReminderInterview,
} from "./bdls-winner-reminders";

const INVITED = "2026-12-14T03:00:00.000Z"; // lunes, corrida de pick-winner
const TUESDAY = new Date("2026-12-15T19:00:00.000Z");
const WEDNESDAY = new Date("2026-12-16T19:00:00.000Z");
const THURSDAY = new Date("2026-12-17T19:00:00.000Z");
const FRIDAY = new Date("2026-12-18T19:00:00.000Z");
const FORM_URL = "https://huevsite.io/builder-de-la-semana/tok-1";
const REVIEW_URL = "https://huevsite.io/builder-de-la-semana/review/tok-1";
const ADMIN = "admin@example.test";
const BUILDER = "gianni@example.test";

type Row = WinnerReminderInterview & { closed_at?: string; closed_reason?: string };
type Mail = { to: string; subject: string; html: string };

function interview(overrides: Partial<Row> = {}): Row {
  return {
    id: "interview-1",
    token: "tok-1",
    builder_name: "Gianni Dona",
    builder_username: "giannidona",
    builder_email: BUILDER,
    status: "ready",
    invited_at: INVITED,
    created_at: INVITED,
    expires_at: FRIDAY.toISOString(),
    form_submitted_at: null,
    builder_review_sent_at: null,
    builder_approved_at: null,
    winner_reminder_count: 0,
    winner_reminder_sent_at: null,
    winner_reminder_error: null,
    ...overrides,
  };
}

const IN_REVIEW: Partial<Row> = {
  form_submitted_at: "2026-12-15T12:00:00.000Z",
  builder_review_sent_at: "2026-12-15T12:05:00.000Z",
};

// PostgREST y Resend en memoria: cualquier otra URL hace fallar el test.
function setup(
  t: TestContext,
  rows: Row[],
  opts: { resend?: "ok" | "fail"; migrated?: boolean } = {}
) {
  const env: Record<string, string> = {
    RESEND_API_KEY: "re_test_bdls_reminders",
    CRON_SECRET: "cron-test-secret",
    NOTIFY_EMAIL: ADMIN,
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key",
    NEXT_PUBLIC_SITE_URL: "https://huevsite.io",
  };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  t.mock.method(console, "error", () => {});

  const state = { resend: opts.resend ?? "ok", mails: [] as Mail[] };

  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : null;

    if (url.origin === "https://api.resend.com") {
      state.mails.push(body);
      if (body.to === ADMIN) return Response.json({ id: "email_123" });
      return state.resend === "ok"
        ? Response.json({ id: "email_123" })
        : Response.json(
            { name: "validation_error", message: "Mailbox unavailable", statusCode: 422 },
            { status: 422 }
          );
    }

    assert.equal(url.origin, "http://supabase.test");
    // El resto del cron diario tiene sus propios tests: acá esas tablas no existen.
    if (url.pathname !== "/rest/v1/builder_interviews") {
      return Response.json({ code: "PGRST205", message: "not in the schema cache" }, { status: 404 });
    }
    if (opts.migrated === false && (url.search + init?.body).includes("winner_reminder")) {
      return Response.json(
        { code: "42703", message: "column builder_interviews.winner_reminder_count does not exist" },
        { status: 400 }
      );
    }

    const matched = rows.filter((row) =>
      Array.from(url.searchParams).every(([col, filter]) => {
        if (col === "select") return true;
        const value = row[col as keyof Row];
        const [op, ...rest] = filter.split(".");
        const arg = rest.join(".");
        if (op === "eq") return String(value) === arg;
        if (op === "gte") return String(value) >= arg;
        if (op === "is") return value === null;
        if (op === "in") return arg.slice(1, -1).split(",").includes(String(value));
        return assert.fail(`Unexpected filter: ${col}=${filter}`);
      })
    );
    if (init?.method === "PATCH") {
      for (const row of matched) Object.assign(row, body);
    }
    return Response.json(matched);
  });

  return state;
}

async function runCron(t: TestContext, now: Date) {
  const { GET } = await import("../app/api/cron/bdls-followup-alert/route");
  t.mock.timers.reset();
  t.mock.timers.enable({ apis: ["Date"], now });
  const response = await GET(
    new NextRequest("http://localhost/api/cron/bdls-followup-alert", {
      headers: { authorization: "Bearer cron-test-secret" },
    })
  );
  return { status: response.status, json: await response.json() };
}

test("el cron es diario y los recordatorios del form salen miércoles y jueves", async () => {
  const { default: config } = await import("../vercel.json");
  const cron = config.crons.find((c) => c.path === "/api/cron/bdls-followup-alert");
  assert.equal(cron?.schedule, "0 19 * * *");
  assert.deepEqual(BDLS_WINNER_REMINDER_WEEKDAYS, [3, 4]);
  assert.equal(MAX_BDLS_WINNER_REMINDERS, 2);
});

test("miércoles sin form: el ganador recibe el link del form", async (t) => {
  const rows = [interview()];
  const state = setup(t, rows);

  const { json } = await runCron(t, WEDNESDAY);

  assert.deepEqual(json.reminders.sent, [{ username: "giannidona", step: "form", reminder: 1 }]);
  assert.deepEqual(json.closed, []);
  assert.equal(state.mails.length, 1);
  assert.equal(state.mails[0].to, BUILDER);
  assert.ok(state.mails[0].html.includes(`href="${FORM_URL}"`));
  assert.ok(!state.mails[0].html.includes(REVIEW_URL));
  assert.equal(rows[0].winner_reminder_count, 1);
  assert.equal(rows[0].winner_reminder_sent_at, WEDNESDAY.toISOString());
  assert.equal(rows[0].status, "ready");
});

test("miércoles con la nota sin aprobar: el ganador recibe el link de la review", async (t) => {
  const state = setup(t, [interview(IN_REVIEW)]);

  const { json } = await runCron(t, WEDNESDAY);

  assert.deepEqual(json.reminders.sent, [{ username: "giannidona", step: "review", reminder: 1 }]);
  assert.equal(state.mails.length, 1);
  assert.equal(state.mails[0].to, BUILDER);
  assert.ok(state.mails[0].html.includes(`href="${REVIEW_URL}"`));
});

test("la semana completa sin respuesta: dos recordatorios, cierre el viernes y nada a Tomás", async (t) => {
  const rows = [interview()];
  const state = setup(t, rows);

  for (let day = 14; day <= 20; day++) {
    await runCron(t, new Date(`2026-12-${day}T19:00:00.000Z`));
  }

  assert.deepEqual(state.mails.map((mail) => mail.to), [BUILDER, BUILDER]);
  assert.notEqual(state.mails[0].subject, state.mails[1].subject);
  assert.equal(rows[0].winner_reminder_count, 2);
  assert.equal(rows[0].winner_reminder_sent_at, THURSDAY.toISOString());
  assert.equal(rows[0].status, "expired");
  assert.equal(rows[0].closed_reason, "no_form");
  assert.equal(rows[0].closed_at, FRIDAY.toISOString());
});

test("repetir el cron el mismo día no reenvía", async (t) => {
  const state = setup(t, [interview()]);
  await runCron(t, WEDNESDAY);
  await runCron(t, new Date(WEDNESDAY.getTime() + 60 * 60 * 1000));
  assert.equal(state.mails.length, 1);
});

test("dos corridas concurrentes mandan un solo mail", async (t) => {
  const rows = [interview()];
  const state = setup(t, rows);
  await Promise.all([runCron(t, WEDNESDAY), runCron(t, WEDNESDAY)]);
  assert.equal(state.mails.length, 1);
  assert.equal(rows[0].winner_reminder_count, 1);
});

test("si Resend falla queda registrado, no reintenta ese día y el jueves va el primer texto", async (t) => {
  const rows = [interview()];
  const state = setup(t, rows, { resend: "fail" });

  const { json } = await runCron(t, WEDNESDAY);
  assert.deepEqual(json.reminders.sent, []);
  assert.deepEqual(json.reminders.failed, [
    { username: "giannidona", error: "Mailbox unavailable" },
  ]);
  assert.equal(rows[0].winner_reminder_count, 1);
  assert.equal(rows[0].winner_reminder_error, "Mailbox unavailable");

  await runCron(t, WEDNESDAY);
  const toBuilder = () => state.mails.filter((mail) => mail.to === BUILDER);
  assert.equal(toBuilder().length, 1);
  const alerts = state.mails.filter((mail) => mail.to === ADMIN);
  assert.equal(alerts.length, 1, "una falla de Resend sí es técnica");
  assert.match(alerts[0].subject, /resend, 422/);

  state.resend = "ok";
  await runCron(t, THURSDAY);
  assert.equal(toBuilder().length, 2);
  assert.equal(toBuilder()[1].subject, toBuilder()[0].subject);
  assert.equal(rows[0].winner_reminder_count, 2);
  assert.equal(rows[0].winner_reminder_error, null);
});

test("sin la migración los recordatorios avisan el error y el cierre del viernes corre igual", async (t) => {
  const rows = [interview()];
  const state = setup(t, rows, { migrated: false });

  const wednesday = await runCron(t, WEDNESDAY);
  assert.equal(wednesday.json.success, false);
  assert.match(wednesday.json.reminders.error, /does not exist/);
  assert.deepEqual(state.mails.map((mail) => mail.to), [ADMIN]);

  const friday = await runCron(t, FRIDAY);
  assert.equal(friday.status, 200);
  assert.deepEqual(friday.json.closed, [{ username: "giannidona", reason: "no_form" }]);
  // El viernes vuelve a fallar la consulta de recordatorios y avisa otra vez.
  assert.deepEqual(state.mails.map((mail) => mail.to), [ADMIN, ADMIN]);
});

test("el cierre pasa una sola vez, al vencer, y no manda ningún mail", async (t) => {
  // Recordatorios agotados: cualquier mail que salga sería un aviso del cierre.
  // La nota sin aprobar se publica al vencer: está en bdls-flow.test.ts.
  const rows = [
    interview({ winner_reminder_count: MAX_BDLS_WINNER_REMINDERS }),
    interview({ id: "interview-2", status: "invited", winner_reminder_count: MAX_BDLS_WINNER_REMINDERS }),
    interview({ id: "interview-3", expires_at: "2027-01-13T03:00:00.000Z", winner_reminder_count: MAX_BDLS_WINNER_REMINDERS }),
  ];
  const state = setup(t, rows);

  for (const day of [14, 15, 16, 17]) {
    const { json } = await runCron(t, new Date(`2026-12-${day}T19:00:00.000Z`));
    assert.deepEqual(json.closed, []);
  }
  const friday = await runCron(t, FRIDAY);
  assert.equal(friday.json.success, true);
  assert.deepEqual(friday.json.closed.map((c: { reason: string }) => c.reason), ["no_form", "no_form"]);
  assert.equal(rows[2].status, "ready", "la de 30 días sigue abierta");
  assert.deepEqual((await runCron(t, FRIDAY)).json.closed, []);
  assert.equal(state.mails.length, 0);
});

test("no le escribe al builder cuando no hay nada pendiente de su lado", () => {
  assert.ok(nextWinnerReminder(interview(), WEDNESDAY));
  assert.ok(nextWinnerReminder(interview(IN_REVIEW), WEDNESDAY));

  const skipped: Record<string, Partial<Row>> = {
    publicada: { status: "published" },
    expirada: { status: "expired" },
    "form y nota aprobados": { ...IN_REVIEW, builder_approved_at: "2026-12-15T15:00:00.000Z" },
    "form enviado y nota todavía sin mandar": { form_submitted_at: "2026-12-15T12:00:00.000Z" },
    "nota regenerándose": { ...IN_REVIEW, status: "generating" },
    "nota que falló al regenerarse": { ...IN_REVIEW, status: "submitted" },
    "sin email": { builder_email: null },
    "link vencido": { expires_at: "2026-12-16T18:59:00.000Z" },
    "fuera de la ventana": { invited_at: "2026-12-08T03:00:00.000Z" },
    "límite alcanzado": { winner_reminder_count: MAX_BDLS_WINNER_REMINDERS },
    "invitado hace unas horas": { invited_at: "2026-12-16T12:00:00.000Z" },
    "nota mandada hace unas horas": {
      ...IN_REVIEW,
      builder_review_sent_at: "2026-12-16T12:00:00.000Z",
    },
    "recordatorio hace unas horas": {
      winner_reminder_count: 1,
      winner_reminder_sent_at: "2026-12-16T12:00:00.000Z",
    },
  };
  for (const [reason, overrides] of Object.entries(skipped)) {
    assert.equal(nextWinnerReminder(interview(overrides), WEDNESDAY), null, reason);
  }
});

test("los días que no son de recordatorio no le escribe a nadie", () => {
  assert.equal(nextWinnerReminder(interview(), TUESDAY), null);
  assert.equal(nextWinnerReminder(interview(), FRIDAY), null);
});

const REMINDED_FORM: Partial<Row> = {
  winner_reminder_count: MAX_BDLS_WINNER_REMINDERS,
  winner_reminder_sent_at: "2026-12-15T10:00:00.000Z",
};

test("los de la nota no dependen del día de semana ni de la ventana de 7 días", () => {
  // Invitación de 30 días que vence un miércoles a las 03:00 UTC.
  const row = interview({ ...IN_REVIEW, ...REMINDED_FORM, expires_at: "2027-01-13T03:00:00.000Z" });
  const at = (iso: string) => nextWinnerReminder(row, new Date(iso))?.reminder ?? null;
  assert.equal(at("2027-01-10T19:00:00.000Z"), null, "faltan 56 h");
  assert.equal(at("2027-01-11T19:00:00.000Z"), 1, "faltan 32 h, lunes");
  assert.equal(at("2027-01-12T19:00:00.000Z"), 2, "faltan 8 h, martes");
  assert.equal(at("2027-01-13T19:00:00.000Z"), null, "ya venció");
});

test("a cualquier hora que venza, el cron diario manda exactamente dos", () => {
  for (let minutes = 0; minutes < 24 * 60; minutes += 10) {
    const expires = Date.parse("2026-12-27T19:00:00.000Z") + minutes * 60_000;
    const row = interview({ ...IN_REVIEW, ...REMINDED_FORM, expires_at: new Date(expires).toISOString() });
    const sent: number[] = [];
    for (let day = 18; day <= 29; day++) {
      const now = new Date(`2026-12-${day}T19:00:00.000Z`);
      const mail = nextWinnerReminder(row, now);
      if (!mail) continue;
      sent.push(mail.reminder);
      row.winner_reminder_count += 1;
      row.winner_reminder_sent_at = now.toISOString();
    }
    assert.deepEqual(sent, [1, 2], row.expires_at!);
  }
});

test("pedir cambios después de los dos recordatorios no habilita un tercero", () => {
  const row = interview({
    ...IN_REVIEW,
    expires_at: "2026-12-28T19:48:58.000Z",
    winner_reminder_count: 2,
    winner_reminder_sent_at: "2026-12-27T19:00:04.000Z",
    builder_review_sent_at: "2026-12-27T20:00:00.000Z",
  });
  assert.equal(nextWinnerReminder(row, new Date("2026-12-28T19:00:04.000Z")), null);
});
