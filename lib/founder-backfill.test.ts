import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { founderBackfillSql, founderLedgerRows, listOrders, resolveFounderBuyer, writeFounderLedger, type LemonOrder } from "../scripts/backfill-founder-purchases";
import { founderRefundAlreadyRecorded, founderVariantIds, markLemonOrderRefunded } from "./lemon-purchases";

const founder = founderVariantIds()[0];
const order: LemonOrder = {
  id: "123",
  attributes: { status: "paid", total: 7900, test_mode: false, first_order_item: { variant_id: founder } },
  meta: { custom_data: { utm_source: "launch", ref: "builder" } },
};

test("Founder backfill maps a live paid order and optional webhook attribution", () => {
  const user = "04784824-9d57-4f20-92a5-6941f883a718";
  assert.deepEqual(founderLedgerRows(order, user), [{
    user_id: user, lemon_id: "123", variant_id: founder, event_name: "order_created", status: "paid",
    utm_source: "launch", utm_medium: null, utm_campaign: null, utm_content: null, ref: "builder",
  }]);
  assert.equal(founderLedgerRows(order)[0]?.user_id, null);
});

test("Founder backfill reconciles full and partial refunds and skips non-sales", () => {
  for (const status of ["refunded", "partial_refund"]) {
    const rows = founderLedgerRows({ ...order, attributes: { ...order.attributes, status } });
    assert.deepEqual(rows.map(({ event_name, status, lemon_id }) => [event_name, status, lemon_id]), [
      ["order_created", "refunded", "123"], ["order_refunded", "backfilled_refund", "123"],
    ]);
  }
  for (const attrs of [
    { status: "pending" }, { status: "fraudulent" }, { test_mode: true }, { total: 0 },
    { first_order_item: { variant_id: "non-founder" } },
  ]) assert.deepEqual(founderLedgerRows({ ...order, attributes: { ...order.attributes, ...attrs } }), []);
});

test("Founder backfill SQL preserves existing ledger rows and never contains buyer emails", () => {
  const rows = founderLedgerRows({
    ...order,
    attributes: { ...order.attributes, status: "refunded", user_email: "synthetic@example.org" },
    meta: { custom_data: { ref: "friend's\\link" } },
  });
  const sql = founderBackfillSql(rows);
  assert.match(sql, /on conflict \(event_name, lemon_id\) do nothing/);
  assert.match(sql, /b\.event_name = 'order_refunded' and p\.event_name = 'order_created'/);
  assert.ok(sql.includes("friend''s"));
  assert.ok(!sql.includes("synthetic@example.org"));
});

test("both backfill modes reconcile missing variants and paid statuses without replacing known values", async () => {
  const rows = [order, { ...order, id: "456" }, { ...order, id: "789" }].flatMap(item => founderLedgerRows(item));
  rows.push(...founderLedgerRows({ ...order, id: "999", attributes: { ...order.attributes, status: "refunded" } }));
  assert.match(founderBackfillSql(rows), /set variant_id = b\.variant_id, updated_at = now\(\)[\s\S]*?where p\.event_name = b\.event_name and p\.lemon_id = b\.lemon_id and p\.variant_id is null/);
  assert.match(founderBackfillSql(rows), /set status = 'paid', updated_at = now\(\)\s+from founder_backfill as b\s+where b\.event_name = 'order_created' and b\.status = 'paid'\s+and p\.event_name = b\.event_name and p\.lemon_id = b\.lemon_id and p\.status is null/);

  const existing = [
    { ...rows[0], variant_id: null, status: null },
    { ...rows[1], variant_id: "existing", utm_source: "existing-source", status: "refunded" },
    { ...rows[2], status: "pending" },
  ];
  const supabase = createClient("https://example.org", "test-key", {
    global: { fetch: async (request, init) => {
      const url = new URL(String(request));
      if (init?.method === "POST") {
        assert.match(new Headers(init.headers).get("prefer") ?? "", /resolution=ignore-duplicates/);
      } else {
        assert.equal(init?.method, "PATCH");
        const patch = JSON.parse(String(init?.body));
        if (patch.variant_id) {
          assert.equal(url.searchParams.get("variant_id"), "is.null");
          assert.equal(patch.variant_id, founder);
          if (url.searchParams.get("event_name") === "eq.order_created") {
            assert.equal(url.searchParams.get("lemon_id"), "in.(123,456,789,999)");
            for (const row of existing) if (row.variant_id === null) row.variant_id = patch.variant_id;
          } else {
            assert.equal(url.searchParams.get("event_name"), "eq.order_refunded");
            assert.equal(url.searchParams.get("lemon_id"), "in.(999)");
          }
        } else if (patch.status === "paid") {
          assert.equal(url.searchParams.get("event_name"), "eq.order_created");
          assert.equal(url.searchParams.get("lemon_id"), "in.(123,456,789)");
          assert.equal(url.searchParams.get("status"), "is.null");
          for (const row of existing) if (row.status === null) row.status = patch.status;
        } else {
          assert.equal(patch.status, "refunded");
          assert.equal(url.searchParams.get("event_name"), "eq.order_created");
          assert.equal(url.searchParams.get("lemon_id"), "in.(999)");
        }
      }
      return new Response(null, { status: 204 });
    } },
  });
  await writeFounderLedger(supabase, rows);
  assert.deepEqual(existing.map(row => row.variant_id), [founder, "existing", founder]);
  assert.equal(existing[1].utm_source, "existing-source");
  assert.deepEqual(existing.map(row => row.status), ["paid", "refunded", "pending"]);
});

test("Founder backfill leaves an auth-only buyer unlinked instead of using a missing profile ID", async () => {
  const id = "04784824-9d57-4f20-92a5-6941f883a718";
  const email = "synthetic@example.org";
  let hasProfile = false;
  let authRequests = 0;
  const supabase = createClient("https://example.org", "test-key", {
    global: { fetch: async request => {
      const url = new URL(String(request));
      if (url.pathname === "/auth/v1/admin/users") {
        authRequests++;
        return Response.json({ users: [{ id, email }] });
      }
      assert.equal(url.pathname, "/rest/v1/profiles");
      if (url.searchParams.has("email")) return Response.json([]);
      assert.equal(url.searchParams.get("id"), `eq.${id}`);
      return Response.json(hasProfile ? [{ id }] : []);
    } },
  });
  const buyer = { ...order, attributes: { ...order.attributes, user_email: email } };
  assert.equal(founderLedgerRows(buyer, await resolveFounderBuyer(supabase, buyer))[0].user_id, null);
  assert.equal(authRequests, 1);
  hasProfile = true;
  assert.equal(await resolveFounderBuyer(supabase, buyer), id);
});

test("a backfilled refund does not suppress revocation until the webhook records completion", async () => {
  const rows = founderLedgerRows({ ...order, attributes: { ...order.attributes, status: "refunded" } });
  const supabase = {
    from(table: string) {
      assert.equal(table, "lemon_purchases");
      return {
        select() {
          let matching = rows;
          return {
            eq(key: "event_name" | "lemon_id" | "status", value: string) {
              matching = matching.filter(row => row[key] === value);
              return this;
            },
            async maybeSingle() { return { data: matching[0] ?? null, error: null }; },
          };
        },
        upsert(refund: { event_name: string; lemon_id: string }) {
          assert.ok(rows.some(row => row.event_name === refund.event_name && row.lemon_id === refund.lemon_id));
          return { select: async () => ({ data: [], error: null }) };
        },
        update(patch: { status: string }) {
          return {
            in(key: "event_name", values: string[]) {
              return {
                async eq(secondKey: "lemon_id", value: string) {
                  for (const row of rows) {
                    if (values.includes(row[key]) && row[secondKey] === value) row.status = patch.status;
                  }
                  return { error: null };
                },
              };
            },
          };
        },
      };
    },
  };
  assert.equal(await founderRefundAlreadyRecorded(supabase, order.id), false);
  await markLemonOrderRefunded(supabase, order.id, null, founder);
  assert.equal(await founderRefundAlreadyRecorded(supabase, order.id), true);
});

test("Founder backfill reads each Lemon page with GET and refuses off-origin pagination", async (t) => {
  const next = "https://api.lemonsqueezy.com/v1/orders?page%5Bnumber%5D=2";
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (request: URL, init: RequestInit) => {
    calls++;
    assert.equal(request.origin, "https://api.lemonsqueezy.com");
    assert.equal(init.method, "GET");
    if (calls === 1) return Response.json({ data: [order], links: { next } });
    if (calls === 2) {
      assert.equal(request.href, next);
      return Response.json({ data: [order] });
    }
    return Response.json({ data: [], links: { next: "https://example.org/v1/orders" } });
  });
  assert.deepEqual(await listOrders("test-key"), [order]);
  await assert.rejects(listOrders("test-key"), /Unexpected Lemon pagination link/);
  assert.equal(calls, 3);
});
