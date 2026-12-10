import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { BING_SITE_AUTH_CODE, BING_SITE_AUTH_PATH, isBingSiteAuthPath } from "./bing-site-auth";

const XML = `<?xml version="1.0"?>
<users>
	<user>${BING_SITE_AUTH_CODE}</user>
</users>
`;

test("BingSiteAuth.xml is the exact file Bing asked for", () => {
  const file = readFileSync(new URL("../public/BingSiteAuth.xml", import.meta.url), "utf8");
  assert.equal(file, XML);
  assert.equal(file.includes(BING_SITE_AUTH_CODE), true);
});

test("middleware and robots let /BingSiteAuth.xml through", () => {
  assert.equal(isBingSiteAuthPath(BING_SITE_AUTH_PATH), true);
  assert.equal(isBingSiteAuthPath("/bing-site-auth.xml"), false);
  assert.equal(isBingSiteAuthPath("/BingSiteAuth.xml/"), false);

  const middleware = readFileSync(new URL("../middleware.ts", import.meta.url), "utf8");
  const early = middleware.indexOf("if (isBingSiteAuthPath");
  const supabase = middleware.indexOf("createServerClient(");
  assert.ok(early > -1 && early < supabase, "the Bing file returns before auth and rewrites");

  const robots = readFileSync(new URL("../public/robots.txt", import.meta.url), "utf8");
  assert.match(robots, /^Allow: \/BingSiteAuth\.xml$/m);
  assert.equal(robots.includes("Disallow: /BingSiteAuth.xml"), false);

  const config = readFileSync(new URL("../next.config.js", import.meta.url), "utf8");
  assert.equal(config.includes("BingSiteAuth"), false);

  const home = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(home, /"msvalidate\.01": BING_SITE_AUTH_CODE/);
});
