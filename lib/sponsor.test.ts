import assert from "node:assert/strict";
import { test } from "node:test";
import { currentLaunchWeek, launchWeekStart } from "@/lib/launch-week";
import { getWeekSponsor, handleSponsorOrder, reserveSponsor } from "@/lib/sponsor-bookings";
import { sponsorEmailHtml } from "@/lib/sponsor-email";
import { bookableSponsorWeek, parseSponsor, sponsorPlainText, sponsorWeeks, weeklySponsorHref } from "@/lib/sponsor";

const bookingId = "42ce9cae-8dcd-4aa6-9cc8-aa275f1ac5b3";
const sponsor = {
  company_name: "Build <Fast> & Co.",
  website_url: "https://example.com/?source=hunt&medium=email",
  logo_url: "https://example.com/logo.png",
  tagline: "Ship <your> ideas.",
};

test("dashboard sponsor lookup only selects the requested week's paid public creative", async () => {
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-client-injected";
  const filters: Record<string, string> = {};
  let creative: Record<string, unknown> | null = sponsor;
  const query = {
    select(columns: string) {
      assert.equal(columns, "company_name, website_url, logo_url, tagline");
      return query;
    },
    eq(column: string, value: string) { filters[column] = value; return query; },
    async maybeSingle() { return { data: creative, error: null }; },
  };
  const db = { from(table: string) { assert.equal(table, "sponsor_bookings"); return query; } } as unknown as Parameters<typeof getWeekSponsor>[1];
  try {
    assert.deepEqual(await getWeekSponsor("2026-W53", db), sponsor);
    assert.deepEqual(filters, { week_start: "2026-12-28", status: "paid" });
    creative = null;
    assert.equal(await getWeekSponsor("2026-W53", db), null);
    creative = { ...sponsor, website_url: "javascript:alert(1)" };
    assert.equal(await getWeekSponsor("2026-W53", db), null);
    assert.equal(await getWeekSponsor("invalid-week", db), null);
  } finally {
    if (originalKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
  }
});

test("sponsor dates use UTC ISO weeks and sell only the next eight weeks", () => {
  const now = new Date("2027-01-04T00:30:00+01:00");
  assert.equal(currentLaunchWeek(now), "2026-W53");
  assert.equal(launchWeekStart("2026-W53"), "2026-12-28");
  assert.equal(launchWeekStart("2027-W53"), null);
  assert.equal(bookableSponsorWeek("2026-W53", now), null);
  assert.equal(bookableSponsorWeek("2027-W01", now), "2027-01-04");
  assert.equal(bookableSponsorWeek("2027-W08", now), "2027-02-22");
  assert.equal(bookableSponsorWeek("2027-W09", now), null);
  assert.equal(sponsorWeeks(new Date("2027-01-04T00:00:00Z"))[0], "2027-W02");
});

test("booking conflict from the unique week index is rejected, not overwritten", async () => {
  const rows = new Map<string, string>();
  const db = {
    from: () => ({
      insert: (row: { week_start: string }) => ({
        select: () => ({
          single: async () => {
            if (rows.has(row.week_start)) return { data: null, error: { code: "23505" } };
            rows.set(row.week_start, bookingId);
            return { data: { id: bookingId }, error: null };
          },
        }),
      }),
    }),
  } as unknown as Parameters<typeof reserveSponsor>[0];
  const slot = { ...sponsor, week_start: "2027-01-04", checkout_expires_at: "2026-12-29T00:00:00Z" };
  const results = await Promise.all([
    reserveSponsor(db, { ...slot, buyer_id: "buyer-1" }),
    reserveSponsor(db, { ...slot, buyer_id: "buyer-2" }),
  ]);
  assert.deepEqual(results, [bookingId, null]);
});

test("webhook scopes confirmation to the paid USD $50 sponsor variant and replays the same order only", async () => {
  let savedOrder: string | undefined;
  const db = {
    from: (table: string) => {
      assert.equal(table, "sponsor_bookings");
      return {
        update: (row: { lemon_order_id: string; status: string }) => {
          assert.equal(row.status, "paid");
          return {
            eq: (column: string, id: string) => {
              assert.equal(column, "id");
              assert.equal(id, bookingId);
              return {
                or: (filter: string) => {
                  assert.equal(filter, `status.eq.pending,and(status.eq.paid,lemon_order_id.eq.${row.lemon_order_id})`);
                  return {
                    select: (columns: string) => {
                      assert.deepEqual(columns.split(","), ["id", "status", "lemon_order_id"]);
                      return {
                        maybeSingle: async () => {
                          if (savedOrder && savedOrder !== row.lemon_order_id) return { data: null, error: null };
                          savedOrder = row.lemon_order_id;
                          return { data: { id: bookingId }, error: null };
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  } as unknown as Parameters<typeof handleSponsorOrder>[0];
  const meta = { event_name: "order_created", custom_data: { sponsor_booking_id: bookingId } };
  const attrs = { status: "paid", subtotal_usd: 5000, discount_total: 0, first_order_item: { variant_id: 77 } };
  const attributes = (overrides = {}) => ({ id: "123", attributes: { ...attrs, ...overrides } });
  assert.equal(await handleSponsorOrder(db, { meta: { event_name: "order_created" }, data: attributes({ first_order_item: { variant_id: 12 } }) }, "77"), null);
  assert.equal((await handleSponsorOrder(db, { meta, data: attributes({ status: "unpaid" }) }, "77"))?.status, 200);
  assert.equal((await handleSponsorOrder(db, { meta, data: attributes({ subtotal_usd: 4900 }) }, "77"))?.status, 422);
  assert.equal((await handleSponsorOrder(db, { meta, data: attributes({ discount_total: 100 }) }, "77"))?.status, 422);
  assert.equal(savedOrder, undefined);
  assert.equal((await handleSponsorOrder(db, { meta, data: attributes() }, "77"))?.status, 200);
  assert.equal((await handleSponsorOrder(db, { meta, data: attributes() }, "77"))?.status, 200);
  assert.equal((await handleSponsorOrder(db, { meta, data: { ...attributes(), id: "124" } }, "77"))?.status, 409);
  assert.equal(savedOrder, "123");
});

test("Beehiiv fragment escapes sponsor copy and only allows HTTPS URLs", () => {
  assert.deepEqual(parseSponsor(sponsor), sponsor);
  assert.equal(parseSponsor({ ...sponsor, logo_url: "java\nscript:alert(1)" }), null);
  assert.equal(parseSponsor({ ...sponsor, website_url: "//example.com" }), null);
  assert.equal(sponsorEmailHtml({ ...sponsor, website_url: "data:text/html,oops" }), "");
  const html = sponsorEmailHtml(sponsor);
  assert.match(html, /Build &lt;Fast&gt; &amp; Co\./);
  assert.match(html, /source=hunt&amp;medium=email/);
  assert.doesNotMatch(html, /<your>/);
});

test("sponsor URLs must fit the length limit after encoding and round-trip through storage", () => {
  const base = "https://example.test/";
  const tooLong = base + "é".repeat(340);
  const atLimit = base + "é".repeat(337) + "a".repeat(5);
  for (const field of ["website_url", "logo_url"] as const) {
    assert.equal(parseSponsor({ ...sponsor, [field]: tooLong }), null);
    const stored = parseSponsor({ ...sponsor, [field]: atLimit });
    assert.ok(stored);
    assert.equal(stored[field].length, 2048);
    assert.deepEqual(parseSponsor({ ...stored }), stored);
  }
});

test("the weekly sponsor link carries its UTM set on every surface and keeps its own params", () => {
  for (const placement of ["feed_weekly_sponsor", "dashboard_weekly_sponsor", "newsletter_weekly_sponsor"] as const) {
    const params = new URL(weeklySponsorHref(sponsor, placement)).searchParams;
    assert.equal(params.get("source"), "hunt");
    assert.equal(params.get("utm_source"), "huevsite.io");
    assert.equal(params.get("utm_medium"), "sponsor");
    assert.equal(params.get("utm_campaign"), "weekly_sponsor");
    assert.equal(params.get("utm_content"), placement);
  }
  assert.equal(weeklySponsorHref({ website_url: "javascript:alert(1)" }, "feed_weekly_sponsor"), "");
  assert.match(sponsorEmailHtml(sponsor), /utm_content=newsletter_weekly_sponsor/);
  assert.match(sponsorPlainText(sponsor), /utm_content=newsletter_weekly_sponsor/);
});

test("the newsletter labels the paid placement as Destacado", () => {
  assert.match(sponsorPlainText(sponsor), /^Destacado de la semana: /);
  assert.match(sponsorEmailHtml(sponsor), />Destacado de la semana<\/p>/);
});
