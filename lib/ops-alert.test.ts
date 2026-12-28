import assert from "node:assert/strict";
import test from "node:test";
import { OPS_ALERT_COOLDOWN_MS, sanitizeError, sendOpsAlert, statusGroup } from "./ops-alert";
import { NOTIFY, cronRequest, fakeBackend, httpError } from "./test-support/fake-backend";

const NOW = "2026-12-28T03:05:00.000Z";

for (const status of [401, 402, 403, 429, 500, 503]) {
  test(`un ${status} avisa con flujo, servicio, status y error`, async (t) => {
    const state = fakeBackend(t, { now: NOW });
    const result = await sendOpsAlert({ flow: "BOTW · prueba", service: "buffer:x", httpStatus: status, error: "Plan vencido" });
    assert.deepEqual(result, { sent: true });
    const [mail] = state.mails;
    assert.equal(mail.to, NOTIFY);
    for (const text of ["BOTW · prueba", "buffer:x", String(status), "Plan vencido"]) assert.ok(mail.html.includes(text), text);
  });
}

test("sin respuesta HTTP dice network_error; un error de base sin status dice null", async (t) => {
  const state = fakeBackend(t, { now: NOW });
  await sendOpsAlert({ flow: "f", service: "buffer:x", error: new TypeError("fetch failed") });
  await sendOpsAlert({ flow: "f", service: "supabase", error: { code: "42501", message: "permission denied" } });
  assert.match(state.mails[0].subject, /network_error/);
  assert.match(state.mails[1].subject, /null/);
});

test("el status sale del error cuando no viene aparte", async (t) => {
  const state = fakeBackend(t, { now: NOW });
  await sendOpsAlert({ flow: "f", service: "openrouter", error: Object.assign(new Error("sin crédito"), { httpStatus: 402 }) });
  assert.match(state.mails[0].subject, /402/);
});

test("sin NOTIFY_EMAIL no manda nada ni rompe", async (t) => {
  const state = fakeBackend(t, { env: { NOTIFY_EMAIL: undefined } });
  assert.deepEqual(await sendOpsAlert({ flow: "f", service: "s", error: "x" }), { sent: false, reason: "no_notify_email" });
  assert.equal(state.mails.length, 0);
});

test("ningún secreto llega al mensaje", (t) => {
  fakeBackend(t);
  const secrets = [
    "Authorization: Bearer abc.def-123",
    '{"authorization":"Basic dXNlcjpwYXNzd29yZA=="}',
    "basic dXNlcjpwYXNzd29yZA==",
    "api_key=buf_live_abcdef",
    'password: "hunter2hunter2"',
    "x-api-key: abcdef123456",
    "access_token=zzzzzzzz&x=1",
    "sk-or-v1-abcdefghijkl",
    "re_AbCdEf123456",
    "rechazado buffer-test-key",
    "rechazado mock-service-role-key",
    "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N",
    `${"x".repeat(230)} Bearer secreto-largo-que-cruza-el-corte`,
  ];
  const leaked = /abc\.def|dXNlcjpw|buf_live|hunter2|abcdef123456|zzzzzzzz|or-v1|AbCdEf|buffer-test-key|mock-service|dozjgNry|secreto-largo/;
  for (const secret of secrets) assert.doesNotMatch(sanitizeError(secret), leaked, secret);
  assert.equal(sanitizeError("http_402: Please re-authenticate, basic plan expired"), "http_402: Please re-authenticate, basic plan expired");
});

test("la misma falla no se repite por 6 horas; otro servicio u otro status sí avisan", async (t) => {
  const state = fakeBackend(t, { now: NOW });
  const alert = (service: string, httpStatus: number) => sendOpsAlert({ flow: "f", service, httpStatus, error: "x" });
  await alert("buffer:x", 502);
  assert.deepEqual(await alert("buffer:x", 503), { sent: false, reason: "cooldown" });
  await alert("buffer:x", 429);
  await alert("buffer:linkedin", 502);
  assert.equal(state.mails.length, 3);

  state.advance(OPS_ALERT_COOLDOWN_MS - 1000);
  assert.deepEqual(await alert("buffer:x", 502), { sent: false, reason: "cooldown" });
  state.advance(1000);
  assert.deepEqual(await alert("buffer:x", 502), { sent: true });
  assert.equal(state.rows("ops_alert_cooldowns").length, 3);
});

test("sin la tabla de cooldown alcanza con la memoria", async (t) => {
  const state = fakeBackend(t, { now: NOW, missingTables: ["ops_alert_cooldowns"] });
  const alert = () => sendOpsAlert({ flow: "sin-tabla", service: "s", httpStatus: 500, error: "x" });
  assert.deepEqual(await alert(), { sent: true });
  assert.deepEqual(await alert(), { sent: false, reason: "cooldown" });
  assert.equal(state.mails.length, 1);
});

test("dos fallas a la vez mandan un solo mail", async (t) => {
  const state = fakeBackend(t, { now: NOW });
  const alert = () => sendOpsAlert({ flow: "f", service: "s", httpStatus: 500, error: "x" });
  await Promise.all([alert(), alert()]);
  assert.equal(state.mails.length, 1);
});

test("si Resend rechaza la alerta, la próxima falla vuelve a intentar", async (t) => {
  const state = fakeBackend(t, { now: NOW });
  const ok = state.resend;
  state.resend = () => httpError(500);
  const alert = () => sendOpsAlert({ flow: "f", service: "s", httpStatus: 500, error: "x" });
  assert.deepEqual(await alert(), { sent: false, reason: "email_failed" });
  state.resend = ok;
  assert.deepEqual(await alert(), { sent: true });
});

test("los status se agrupan por causa", () => {
  assert.equal(statusGroup(500, ""), statusGroup(503, ""));
  assert.equal(new Set([401, 402, 403, 429, 404, 500, 200].map((s) => statusGroup(s, ""))).size, 7);
});

test("un error de Buffer en avances avisa por red con su status, y uno de la base también", async (t) => {
  const { GET } = await import("../app/api/cron/avances-builders/route");
  const user_id = "11111111-1111-4111-8111-111111111111";
  const state = fakeBackend(t, {
    now: "2026-12-30T14:00:00.000Z",
    env: { AVANCES_CRON_ENABLED: "true", AVANCES_CRON_DRY_RUN: undefined, BUFFER_IG_CHANNEL_ID: undefined },
    tables: {
      profiles: [{ id: user_id, username: "ana", name: "Ana" }],
      blocks: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          user_id, type: "project", visible: true, sub_site_id: null,
          created_at: "2026-12-29T12:00:00.000Z", data: { title: "Nave", description: "d" },
        },
      ],
    },
  });
  state.buffer = (channel) => httpError(channel === "ch-x" ? 402 : 401, "Bearer buffer-test-key rejected");

  const json = await (await GET(cronRequest("/api/cron/avances-builders"))).json();
  assert.equal(json.reason, "publish_failed");
  assert.deepEqual(state.alerts().map((mail) => mail.subject).sort(), [
    "Falla técnica: Avances de builders (buffer:linkedin, 401)",
    "Falla técnica: Avances de builders (buffer:x, 402)",
  ]);
  assert.ok(!JSON.stringify(state.mails).includes("buffer-test-key"));

  state.missingTables.add("social_avances_log");
  const failed = await GET(cronRequest("/api/cron/avances-builders"));
  assert.equal(failed.status, 500);
  assert.match(state.alerts().at(-1)!.subject, /supabase/);
});
