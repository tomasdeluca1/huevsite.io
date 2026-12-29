import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { normalizeRoute } from "./routes";

const APP = path.join(__dirname, "../../app");
const routeFiles = readdirSync(APP, { recursive: true })
  .map(String)
  .filter((file) => /(^|\/)route\.tsx?$/.test(file));
const routeOf = (file: string) => `/${path.dirname(file)}`;

test("a real path becomes its route pattern, without query, hash or trailing slash", () => {
  assert.equal(normalizeRoute("/api/public/profile/ana?email=a@b.com#x"), "/api/public/profile/[username]");
  assert.equal(normalizeRoute("https://huevsite.io/api/blocks/7f82fa55-8d26-4ead-89a1-b5a4d71f947b/"), "/api/blocks/[id]");
  assert.equal(normalizeRoute("/api/blocks/reorder"), "/api/blocks/reorder");
  assert.equal(normalizeRoute("/api/og/launch/abc"), "/api/og/launch/[id]");
  assert.equal(normalizeRoute("/api/nueva/7f82fa55-8d26-4ead-89a1-b5a4d71f947b"), "/api/nueva/[id]");
  assert.equal(normalizeRoute("/api/blocks/[id]"), "/api/blocks/[id]");
});

test("a username in a page path never survives", () => {
  assert.equal(normalizeRoute("/ana"), "/[username]");
  assert.equal(normalizeRoute("/Ana-Vieja/mi-sitio"), "/[username]/[slug]");
  assert.equal(normalizeRoute("/taste/ana"), "/taste/[username]");
  assert.equal(normalizeRoute("/"), "/");
  assert.equal(normalizeRoute("/dashboard?tab=x"), "/dashboard");
});

test("every API route in app/ is recognized", () => {
  assert.ok(routeFiles.length > 100);
  for (const file of routeFiles.filter((file) => file.startsWith("api/"))) {
    const route = routeOf(file);
    assert.equal(normalizeRoute(route.replace(/\[\w+\]/g, "ana")), route);
  }
});

test("no top-level page is mistaken for a username", () => {
  for (const entry of readdirSync(APP, { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.name.startsWith("[")) assert.equal(normalizeRoute(`/${entry.name}`), `/${entry.name}`);
  }
});

test("each monitored handler declares its own route and method", () => {
  let handlers = 0;
  for (const file of routeFiles) {
    const source = readFileSync(path.join(APP, file), "utf8");
    for (const [, name, route, method] of Array.from(source.matchAll(
      /export const (\w+) = withApiMonitoring\(\{ route: ["']([^"']+)["'], method: ["'](\w+)["'] \}/g
    ))) {
      handlers += 1;
      assert.equal(route, routeOf(file));
      assert.equal(method, name, file);
    }
  }
  assert.ok(handlers >= 80);
});

test("every handler that can answer 401 is monitored, directly or through getAdminClient", () => {
  const unmonitored = routeFiles.filter((file) => {
    const source = readFileSync(path.join(APP, file), "utf8");
    return /status: ?401/.test(source) && !/withApiMonitoring|getAdminClient\(/.test(source);
  });
  assert.deepEqual(unmonitored, []);
});

test("MCP and OAuth token handlers report their 401s", () => {
  for (const file of ["api/mcp/route.ts", "api/oauth/token/route.ts"]) {
    const source = readFileSync(path.join(APP, file), "utf8");
    assert.match(source, /withApiMonitoring/, file);
  }
});
