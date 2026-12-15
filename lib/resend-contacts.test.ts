import assert from "node:assert/strict";
import { test } from "node:test";
import { optOutNewsletter, registerProductUser, RESEND_BASE } from "./resend-contacts";

type Call = { method: string; path: string; body: unknown };
function fake(existing: Record<string, { id: string; unsubscribed: boolean }> = {}) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    const u = new URL(String(url));
    const method = init?.method ?? "GET";
    calls.push({ method, path: u.pathname, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (method === "GET") {
      const c = existing[decodeURIComponent(u.pathname.split("/")[2])];
      return c ? Response.json({ id: c.id, unsubscribed: c.unsubscribed }) : Response.json({}, { status: 404 });
    }
    return Response.json({ id: "x" }, { status: 201 });
  }) as unknown as typeof fetch;
  return { calls, fetcher };
}

test("usuario nuevo sin tilde: sólo a la base de usuarios", async () => {
  const f = fake();
  await registerProductUser({ email: " Ana@B.co ", product: "huevsite-io", newsletter: false }, { key: "k", fetcher: f.fetcher });
  assert.deepEqual(f.calls.find((c) => c.method === "POST")?.body, {
    email: "ana@b.co",
    properties: { source: "app: huevsite-io / signup" },
    segments: [{ id: RESEND_BASE.usersSegmentId }],
  });
});

test("con tilde: segmento y topic de la newsletter", async () => {
  const f = fake();
  await registerProductUser({ email: "a@b.co", product: "huevsite-io", newsletter: true }, { key: "k", fetcher: f.fetcher });
  const body = f.calls.find((c) => c.method === "POST")?.body as Record<string, unknown>;
  assert.deepEqual(body.topics, [{ id: RESEND_BASE.newsletterTopicId, subscription: "opt_in" }]);
});

test("dado de baja global: no vuelve a la newsletter", async () => {
  const f = fake({ "a@b.co": { id: "c1", unsubscribed: true } });
  await registerProductUser({ email: "a@b.co", product: "huevsite-io", newsletter: true }, { key: "k", fetcher: f.fetcher });
  assert.equal(f.calls.some((c) => c.method === "PATCH"), false);
});

test("apagar el switch pone el topic en opt_out", async () => {
  const f = fake();
  assert.deepEqual(await optOutNewsletter("A@b.co", { key: "k", fetcher: f.fetcher }), { ok: true });
  assert.deepEqual(f.calls[0], { method: "PATCH", path: "/contacts/a%40b.co/topics", body: [{ id: RESEND_BASE.newsletterTopicId, subscription: "opt_out" }] });
});

test("sin clave no hace nada", async () => {
  assert.deepEqual(await optOutNewsletter("a@b.co", { key: undefined, fetcher: fake().fetcher }), { ok: false, skipped: true });
});
