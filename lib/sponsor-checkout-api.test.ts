import "next/dist/server/node-environment";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { requestAsyncStorage } from "next/dist/client/components/request-async-storage.external";
import { RequestAsyncStorageWrapper } from "next/dist/server/async-storage/request-async-storage-wrapper";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { POST } from "@/app/api/sponsor/checkout/route";
import { prepareSponsorLogo } from "@/lib/sponsor-logo";
import { SPONSOR_LOGO_MAX_MB, sponsorLogoExceedsPixelLimit, sponsorWeeks } from "@/lib/sponsor";

const bookingId = "42ce9cae-8dcd-4aa6-9cc8-aa275f1ac5b3";
const user = { id: "ff75e78b-a540-42cc-b2a3-4549e639fc1a", email: "buyer@example.test", email_confirmed_at: "2026-12-01T00:00:00.000Z" };
const details = {
  company_name: "Overlay Labs", website_url: "https://example.test/", tagline: "Logos for builders",
};
const hosted = "https://supabase.test/storage/v1/object/public/assets/";

const png = () => sharp({ create: { width: 800, height: 400, channels: 4, background: "#96e138" } }).png().toBuffer();
const fileOf = (bytes: Uint8Array, type = "image/png") => new File([new Uint8Array(bytes)], "fixture.png", { type });

async function checkout(t: TestContext, logo: string | File, options: {
  signedIn?: boolean; uploadFailed?: boolean; alsoUrl?: boolean; uploadHeader?: boolean;
} = {}) {
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: "https://supabase.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: "local-anon",
    SUPABASE_SERVICE_ROLE_KEY: "local-role",
    LEMON_SPONSOR_VARIANT_ID: "123",
    LEMON_SQUEEZY_STORE_ID: "456",
    LEMON_SQUEEZY_API_KEY: "local-fixture",
    LEMON_SQUEEZY_WEBHOOK_SECRET: "local-fixture",
  };
  t.after(() => { process.env = env; });

  const calls: string[] = [];
  let logoUrl = "";
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init: RequestInit) => {
    const url = new URL(String(input));
    calls.push(`${init.method} ${url.pathname}`);
    if (url.pathname === "/auth/v1/user") return Response.json(user);
    if (url.pathname === "/rest/v1/sponsor_bookings" && init.method === "POST") {
      const row = JSON.parse(String(init.body));
      assert.equal(row.buyer_id, user.id);
      logoUrl = row.logo_url;
      return Response.json({ id: bookingId });
    }
    if (url.pathname.startsWith(`/storage/v1/object/assets/sponsor/${user.id}/`)) {
      assert.equal(logoUrl, hosted + url.pathname.split("/assets/")[1]);
      assert.equal(new Headers(init.headers).get("content-type"), "image/png");
      assert.equal((await sharp(init.body as Buffer).metadata()).width, 512);
      if (options.uploadFailed) return Response.json({ message: "Fixture failure" }, { status: 500 });
      return Response.json({ Key: "ok" });
    }
    if (url.pathname === "/rest/v1/sponsor_bookings" && init.method === "PATCH") {
      assert.equal(url.searchParams.get("id"), `eq.${bookingId}`);
      assert.equal(url.searchParams.get("status"), "eq.pending");
      assert.deepEqual(JSON.parse(String(init.body)), { status: "cancelled" });
      return new Response(null, { status: 204 });
    }
    if (url.href === "https://api.lemonsqueezy.com/v1/checkouts") {
      return Response.json({ data: { attributes: { url: "https://example.test/checkout" } } });
    }
    assert.fail(`Unexpected fixture request: ${url}`);
  });

  const headers = new Headers();
  if (options.signedIn !== false) {
    const expires_at = Math.floor(Date.now() / 1000) + 3600;
    const access_token = `fixture.${Buffer.from(JSON.stringify({ sub: user.id, exp: expires_at })).toString("base64url")}.fixture`;
    const value = Buffer.from(JSON.stringify({ access_token, refresh_token: "fixture", expires_at, user })).toString("base64url");
    headers.set("Cookie", `sb-supabase-auth-token=base64-${value}`);
  }
  const week = sponsorWeeks()[0];
  let body: string | FormData;
  if (typeof logo === "string") {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify({ ...details, logo_url: logo, week });
  } else {
    if (options.uploadHeader !== false) headers.set("X-Sponsor-Upload", "1");
    body = new FormData();
    for (const [key, value] of Object.entries({ ...details, week })) body.set(key, value);
    body.set("logo_file", logo);
    if (options.alsoUrl) body.set("logo_url", "https://example.test/logo.png");
  }
  const req = new NextRequest("http://localhost/api/sponsor/checkout", { method: "POST", headers, body });
  const response = await RequestAsyncStorageWrapper.wrap(requestAsyncStorage, { req }, () => POST(req));
  return { response, calls, logoUrl };
}

test("logo validation rejects oversized, spoofed and corrupt PNGs", async () => {
  const bytes = await png();
  assert.equal(await prepareSponsorLogo(fileOf(bytes, "image/jpeg")), null);
  assert.equal(await prepareSponsorLogo(fileOf(Buffer.from("<svg/>"))), null);
  assert.equal(await prepareSponsorLogo(fileOf(bytes.subarray(0, 33))), null);
  assert.equal(await prepareSponsorLogo(fileOf(new Uint8Array(SPONSOR_LOGO_MAX_MB * 1024 * 1024 + 1))), null);
});

test("a PNG under the byte limit but over the pixel limit is rejected before checkout", async (t) => {
  const bytes = await sharp({
    create: { width: 5000, height: 5000, channels: 3, background: "white" },
  }).png().toBuffer();
  const file = fileOf(bytes);
  assert.ok(file.size < SPONSOR_LOGO_MAX_MB * 1024 * 1024);
  assert.equal(sponsorLogoExceedsPixelLimit(new DataView(await file.slice(0, 24).arrayBuffer())), true);
  const { response, calls } = await checkout(t, file);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "logo_too_large" });
  assert.deepEqual(calls, ["GET /auth/v1/user"]);
});

test("a signed-in buyer reserves a week, stores a validated PNG, then gets checkout", async (t) => {
  const { response, calls, logoUrl } = await checkout(t, fileOf(await png()));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { url: "https://example.test/checkout" });
  assert.match(logoUrl, new RegExp(`/assets/sponsor/${user.id}/[0-9a-f-]+\\.png$`));
  assert.deepEqual(calls.map((call) => call.replace(/[0-9a-f-]+\.png$/, "logo.png")), [
    "GET /auth/v1/user", "POST /rest/v1/sponsor_bookings",
    `POST /storage/v1/object/assets/sponsor/${user.id}/logo.png`, "POST /v1/checkouts",
  ]);
});

test("logo URL checkout still reserves without uploading to Storage", async (t) => {
  const logo = "https://example.test/logo.png";
  const { response, calls, logoUrl } = await checkout(t, logo);
  assert.equal(response.status, 200);
  assert.equal(logoUrl, logo);
  assert.deepEqual(calls, ["GET /auth/v1/user", "POST /rest/v1/sponsor_bookings", "POST /v1/checkouts"]);
});

test("anonymous PNG checkout is rejected before upload", async (t) => {
  const { response, calls } = await checkout(t, fileOf(await png()), { signedIn: false });
  assert.equal(response.status, 401);
  assert.deepEqual(calls, []);
});

test("native cross-origin form submissions cannot invoke multipart checkout", async (t) => {
  const { response, calls } = await checkout(t, fileOf(await png()), { uploadHeader: false });
  assert.equal(response.status, 415);
  assert.deepEqual(calls, []);
});

test("checkout rejects submitting both a logo URL and a PNG", async (t) => {
  const { response, calls } = await checkout(t, fileOf(await png()), { alsoUrl: true });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "invalid_logo" });
  assert.deepEqual(calls, ["GET /auth/v1/user"]);
});

test("a storage upload failure releases the reservation without creating a Lemon checkout", async (t) => {
  const { response, calls } = await checkout(t, fileOf(await png()), { uploadFailed: true });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: "logo_upload_failed" });
  assert.equal(calls.at(-1), "PATCH /rest/v1/sponsor_bookings");
  assert.ok(!calls.includes("POST /v1/checkouts"));
});
