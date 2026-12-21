import assert from "node:assert/strict";
import test from "node:test";
import { buildSubSiteRoutes, type SubSiteSitemapRow } from "./sitemap-sub-sites";

const NOW = new Date("2026-12-21T00:00:00Z");
const SITE_URL = "https://huevsite.io";

function row(overrides: Partial<SubSiteSitemapRow["profiles"]> & { slug?: string }): SubSiteSitemapRow {
  const { slug = "mibio", ...profileOverrides } = overrides;
  return {
    slug,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-02-01T00:00:00Z",
    profiles: { username: "konixdev", ...profileOverrides },
  };
}

test("dueño pro -> incluido", () => {
  const routes = buildSubSiteRoutes(
    [row({ subscription_tier: "pro" })],
    SITE_URL,
    NOW
  );
  assert.deepEqual(
    routes.map((r) => r.url),
    ["https://huevsite.io/konixdev/mibio"]
  );
});

test("dueño sin pro -> excluido (evita el 307 del sub-site en el sitemap)", () => {
  const routes = buildSubSiteRoutes(
    [row({ subscription_tier: "free" })],
    SITE_URL,
    NOW
  );
  assert.deepEqual(routes, []);
});

test("trial vigente -> incluido", () => {
  const future = new Date(NOW.getTime() + 1000 * 60 * 60 * 24 * 5).toISOString();
  const routes = buildSubSiteRoutes(
    [row({ subscription_tier: "free", free_trial_ends_at: future })],
    SITE_URL,
    NOW
  );
  assert.deepEqual(
    routes.map((r) => r.url),
    ["https://huevsite.io/konixdev/mibio"]
  );
});

test("trial vencido -> excluido", () => {
  const past = new Date(NOW.getTime() - 1000 * 60 * 60 * 24 * 5).toISOString();
  const routes = buildSubSiteRoutes(
    [row({ subscription_tier: "free", free_trial_ends_at: past })],
    SITE_URL,
    NOW
  );
  assert.deepEqual(routes, []);
});

test("referral reward vigente -> incluido", () => {
  const future = new Date(NOW.getTime() + 1000 * 60 * 60 * 24 * 5).toISOString();
  const routes = buildSubSiteRoutes(
    [row({ subscription_tier: "free", referral_reward_expires_at: future })],
    SITE_URL,
    NOW
  );
  assert.deepEqual(
    routes.map((r) => r.url),
    ["https://huevsite.io/konixdev/mibio"]
  );
});

test("sin perfil dueño o sin slug -> se descarta la fila", () => {
  const routes = buildSubSiteRoutes(
    [
      { slug: "mibio", profiles: null },
      { slug: null, profiles: { username: "konixdev", subscription_tier: "pro" } },
    ],
    SITE_URL,
    NOW
  );
  assert.deepEqual(routes, []);
});
