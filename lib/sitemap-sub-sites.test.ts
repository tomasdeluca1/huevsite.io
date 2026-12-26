import assert from "node:assert/strict";
import test from "node:test";
import sitemap from "@/app/sitemap";
import { legacySubSiteTarget } from "./legacy-sub-site";

test("el sitemap lista perfiles y no consulta ni emite sub-sitios", async (t) => {
  const env = process.env;
  process.env = {
    ...env,
    NEXT_PUBLIC_SITE_URL: "https://huevsite.io",
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: "mock-publishable-key",
  };
  t.after(() => { process.env = env; });

  const tables: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: URL | RequestInfo) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    tables.push(url.pathname);
    if (url.pathname === "/rest/v1/profiles") {
      return Response.json([{ username: "konixdev", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-02-01T00:00:00Z" }]);
    }
    if (url.pathname === "/rest/v1/sub_sites") {
      return Response.json([{ slug: "mibio", profiles: { username: "konixdev", subscription_tier: "pro" } }]);
    }
    return new Response(null, { status: 200, headers: { "content-range": "*/0" } });
  });

  const urls = (await sitemap()).map((route) => route.url);

  assert.ok(urls.includes("https://huevsite.io/konixdev"));
  assert.deepEqual(urls.filter((url) => url.startsWith("https://huevsite.io/konixdev/")), []);
  assert.equal(tables.some((path) => path.includes("sub_sites")), false);
  assert.equal(new Set(urls).size, urls.length);
});

test("la URL vieja de un sub-sitio lleva al perfil", () => {
  assert.equal(legacySubSiteTarget("konixdev", "huevsite.io"), "/konixdev");
  assert.equal(legacySubSiteTarget("Konix-Dev", "huevsite-git-rama.vercel.app"), "/Konix-Dev");
  assert.equal(legacySubSiteTarget("konixdev", "localhost:3001"), "/konixdev");
});

test("en un dominio propio lleva a la raíz: /<username> volvería a caer en la misma ruta", () => {
  assert.equal(legacySubSiteTarget("konixdev", "tomas.dev"), "/");
  assert.equal(legacySubSiteTarget("konixdev", "www.tomas.dev"), "/");
});

test("un username que no tiene forma de username no redirige", () => {
  for (const username of ["", null, undefined, "..", "/evil.com", "\\evil.com", "%2F%2Fevil.com", "a b", "javascript:alert(1)", "x".repeat(51)]) {
    assert.equal(legacySubSiteTarget(username, "huevsite.io"), null, String(username));
  }
});
