import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_NEWSLETTER_SEGMENT_ID,
  DEFAULT_NEWSLETTER_TOPIC_ID,
  NEWSLETTER_SOURCE,
  subscribeToResendNewsletter,
  unsubscribeFromResendNewsletter,
  type NewsletterFetch,
} from "./resend-newsletter";

const SEGMENT = "4e7bee01-22b3-4e48-b3f2-bb0ad8a7c260";
const TOPIC = "290e884a-351a-4aa2-948c-9ad7f6cfd698";

type Call = { url: string; method: string; body: unknown; authorization: string | null };

function recordingFetch(handler: (call: Call) => Response): { fetch: NewsletterFetch; calls: Call[] } {
  const calls: Call[] = [];
  const fetchImpl: NewsletterFetch = async (input, init) => {
    const call: Call = {
      url: String(input),
      method: init?.method || "GET",
      body: init?.body ? JSON.parse(String(init.body)) : null,
      authorization: new Headers(init?.headers).get("authorization"),
    };
    calls.push(call);
    return handler(call);
  };
  return { fetch: fetchImpl, calls };
}

function pathOf(url: string): string {
  return new URL(url).pathname;
}

test("sin RESEND_API_KEY no llama a Resend ni tira", async () => {
  let called = false;
  const result = await subscribeToResendNewsletter(
    { email: "ana@example.com", name: "Ana" },
    {
      env: {},
      fetch: async () => {
        called = true;
        return new Response("{}", { status: 201 });
      },
    },
  );
  assert.equal(result.ok, false);
  assert.equal(result.error, "missing env");
  assert.equal(called, false);
});

test("el alta crea el contacto en el segmento, opt-in al topic y source huevsite.io", async () => {
  const { fetch, calls } = recordingFetch((call) => {
    if (pathOf(call.url) === "/contact-properties") return new Response("{}", { status: 201 });
    return Response.json({ id: "contact-1" }, { status: 201 });
  });

  const result = await subscribeToResendNewsletter(
    { email: "  Ana@Example.com ", name: "Ana Pérez" },
    { env: { RESEND_API_KEY: "re_test" }, fetch },
  );

  assert.equal(result.ok, true);
  assert.equal(calls.some((call) => call.url.includes("/emails")), false);

  const create = calls.find((call) => call.method === "POST" && pathOf(call.url) === "/contacts");
  assert.ok(create);
  assert.equal(create.authorization, "Bearer re_test");
  assert.deepEqual(create.body, {
    email: "ana@example.com",
    first_name: "Ana",
    last_name: "Pérez",
    unsubscribed: false,
    properties: { source: NEWSLETTER_SOURCE },
    segments: [{ id: SEGMENT }],
    topics: [{ id: TOPIC, subscription: "opt_in" }],
  });
  assert.equal(SEGMENT, DEFAULT_NEWSLETTER_SEGMENT_ID);
  assert.equal(TOPIC, DEFAULT_NEWSLETTER_TOPIC_ID);
  assert.equal(NEWSLETTER_SOURCE, "huevsite.io");
});

test("segmento y topic se pueden pisar con env", async () => {
  const { fetch, calls } = recordingFetch(() => Response.json({ id: "contact-1" }, { status: 201 }));
  const result = await subscribeToResendNewsletter(
    { email: "ana@example.com" },
    {
      env: {
        RESEND_API_KEY: "re_test",
        RESEND_NEWSLETTER_SEGMENT_ID: "seg-custom",
        RESEND_NEWSLETTER_TOPIC_ID: "topic-custom",
      },
      fetch,
    },
  );
  assert.equal(result.ok, true);
  const create = calls.find((call) => call.method === "POST" && pathOf(call.url) === "/contacts");
  assert.ok(create);
  const body = create.body as { segments: { id: string }[]; topics: { id: string; subscription: string }[]; first_name?: string };
  assert.deepEqual(body.segments, [{ id: "seg-custom" }]);
  assert.deepEqual(body.topics, [{ id: "topic-custom", subscription: "opt_in" }]);
  assert.equal(body.first_name, undefined);
});

test("si el contacto ya existe, lo actualiza, lo suma al segmento y lo suscribe al topic", async () => {
  const { fetch, calls } = recordingFetch((call) => {
    if (pathOf(call.url) === "/contacts" && call.method === "POST") {
      return Response.json({ message: "Contact already exists" }, { status: 409 });
    }
    return Response.json({ id: "contact-1" }, { status: 200 });
  });

  const result = await subscribeToResendNewsletter(
    { email: "ana@example.com", name: "Ana" },
    { env: { RESEND_API_KEY: "re_test" }, fetch },
  );

  assert.equal(result.ok, true);
  const emailPath = "/contacts/ana%40example.com";
  const update = calls.find((call) => call.method === "PATCH" && pathOf(call.url) === emailPath);
  assert.ok(update);
  assert.equal((update.body as { properties: { source: string }; unsubscribed: boolean }).properties.source, "huevsite.io");
  assert.equal((update.body as { unsubscribed: boolean }).unsubscribed, false);
  assert.ok(calls.some((call) => call.method === "POST" && pathOf(call.url) === `${emailPath}/segments/${SEGMENT}`));
  const topics = calls.find((call) => call.method === "PATCH" && pathOf(call.url) === `${emailPath}/topics`);
  assert.deepEqual((topics?.body as { topics: unknown }).topics, [{ id: TOPIC, subscription: "opt_in" }]);
});

test("un error de Resend que no es 'ya existe' no suscribe y no tira", async () => {
  const { fetch, calls } = recordingFetch((call) => {
    if (pathOf(call.url) === "/contacts" && call.method === "POST") {
      return Response.json({ message: "invalid email" }, { status: 422 });
    }
    return Response.json({}, { status: 201 });
  });
  const result = await subscribeToResendNewsletter(
    { email: "ana@example.com" },
    { env: { RESEND_API_KEY: "re_test" }, fetch },
  );
  assert.equal(result.ok, false);
  assert.equal(calls.some((call) => call.method === "PATCH"), false);
});

test("si Resend no responde, el alta devuelve error y no tira", async () => {
  const result = await subscribeToResendNewsletter(
    { email: "ana@example.com" },
    {
      env: { RESEND_API_KEY: "re_test" },
      fetch: async () => {
        throw new Error("network down");
      },
    },
  );
  assert.equal(result.ok, false);
});

test("la baja saca el topic y el segmento, sin desuscribir al contacto de todo Resend", async () => {
  const { fetch, calls } = recordingFetch(() => Response.json({}, { status: 200 }));
  const result = await unsubscribeFromResendNewsletter(" Ana@Example.com ", {
    env: { RESEND_API_KEY: "re_test" },
    fetch,
  });
  assert.equal(result.ok, true);
  const emailPath = "/contacts/ana%40example.com";
  const topics = calls.find((call) => call.method === "PATCH" && pathOf(call.url) === `${emailPath}/topics`);
  assert.deepEqual((topics?.body as { topics: unknown }).topics, [{ id: TOPIC, subscription: "opt_out" }]);
  assert.ok(calls.some((call) => call.method === "DELETE" && pathOf(call.url) === `${emailPath}/segments/${SEGMENT}`));
  assert.equal(
    calls.some((call) => call.body && typeof call.body === "object" && "unsubscribed" in (call.body as object)),
    false,
  );
});

test("baja de alguien que no está en Resend cuenta como ok", async () => {
  const { fetch } = recordingFetch(() => Response.json({ message: "not found" }, { status: 404 }));
  const result = await unsubscribeFromResendNewsletter("ana@example.com", {
    env: { RESEND_API_KEY: "re_test" },
    fetch,
  });
  assert.equal(result.ok, true);
});

test("sin email no llama a Resend", async () => {
  let called = false;
  const result = await subscribeToResendNewsletter(
    { email: "   " },
    {
      env: { RESEND_API_KEY: "re_test" },
      fetch: async () => {
        called = true;
        return new Response("{}", { status: 201 });
      },
    },
  );
  assert.equal(result.ok, false);
  assert.equal(result.error, "missing email");
  assert.equal(called, false);
});
