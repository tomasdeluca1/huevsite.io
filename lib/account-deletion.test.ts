import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { deleteAccountByUserId } from "@/lib/account-deletion";

const origin = "https://supabase.test";
const buyerId = "b9634ce4-bf17-435d-8eeb-49ac5ee7d7d1";
const file = (n: number) => `49e08e52-ab93-466f-a541-fbff373cc25${n}.png`;
const path = (n: number) => `sponsor/${buyerId}/${file(n)}`;
const url = (n: number) => `${origin}/storage/v1/object/public/assets/${path(n)}`;

test("account deletion removes only the buyer's cancelled uploaded logos before anonymizing bookings", async () => {
  const calls: string[] = [];
  const db = createClient(origin, "local-fixture", {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      fetch: async (input, init) => {
        const request = new URL(String(input));
        assert.equal(request.origin, origin);
        switch (request.pathname) {
          case "/rest/v1/profiles":
            return Response.json([{ custom_domain: null }]);
          case "/rest/v1/sponsor_bookings":
            calls.push("bookings");
            assert.equal(request.searchParams.get("or"), `(buyer_id.eq.${buyerId},status.in.(pending,paid))`);
            assert.equal(request.searchParams.get("logo_url"), `like.${origin}/storage/v1/object/public/assets/sponsor/${buyerId}/%`);
            return Response.json([
              { status: "pending", logo_url: url(1), checkout_expires_at: "2999-01-01T00:00:00Z" },
              { status: "cancelled", logo_url: url(2) },
              { status: "paid", logo_url: url(3) },
              { status: "cancelled", logo_url: url(4) },
              { status: "paid", logo_url: `${url(4)}?v=1` },
              { status: "cancelled", logo_url: url(5).replace(buyerId, "other-buyer") },
              { status: "cancelled", logo_url: url(6).replace(origin, "https://other.test") },
              { status: "pending", logo_url: url(7), checkout_expires_at: "2000-01-01T00:00:00Z" },
              { status: "cancelled", logo_url: url(8) },
              { status: "pending", logo_url: `${url(8)}?v=1` },
            ]);
          case "/storage/v1/object/assets":
            calls.push("remove");
            assert.equal(init?.method, "DELETE");
            assert.deepEqual(JSON.parse(String(init.body)), { prefixes: [path(2)] });
            return Response.json([]);
          case "/storage/v1/object/list/assets":
            return Response.json([]);
          case `/auth/v1/admin/users/${buyerId}`:
            calls.push("delete user");
            assert.equal(init?.method, "DELETE");
            return Response.json({});
          default:
            assert.fail(`Unexpected fixture request: ${request}`);
        }
      },
    },
  });

  await deleteAccountByUserId(db, buyerId);
  assert.deepEqual(calls, ["bookings", "remove", "delete user"]);
});
