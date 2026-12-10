import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  INDEXNOW_KEY,
  collectSitemapUrls,
  indexNowPayloads,
  isSitemapIndex,
  parseSitemapLocs,
  pingIndexNow,
  urlsForIndexNow,
} from "./indexnow";

test("the public key file is exactly the key IndexNow will look up", () => {
  const file = path.join(process.cwd(), "public", `${INDEXNOW_KEY}.txt`);
  assert.equal(readFileSync(file, "utf8"), INDEXNOW_KEY);
  assert.match(INDEXNOW_KEY, /^[a-zA-Z0-9-]{8,128}$/);
});

test("parses locs and follows a sitemap index one level", async () => {
  const index = `<?xml version="1.0"?><sitemapindex><sitemap><loc>https://huevsite.io/child.xml</loc></sitemap></sitemapindex>`;
  const child = `<urlset><url><loc>https://huevsite.io/</loc></url><url><loc>https://huevsite.io/precios?x=1&amp;y=2</loc></url></urlset>`;
  assert.deepEqual(parseSitemapLocs(child), ["https://huevsite.io/", "https://huevsite.io/precios?x=1&y=2"]);
  assert.equal(isSitemapIndex(index), true);
  const fetched: string[] = [];
  const urls = await collectSitemapUrls("https://huevsite.io/sitemap.xml", async (input) => {
    fetched.push(input);
    const body = input.endsWith("child.xml") ? child : index;
    return new Response(body, { status: 200 });
  });
  assert.deepEqual(fetched, ["https://huevsite.io/sitemap.xml", "https://huevsite.io/child.xml"]);
  assert.deepEqual(urls, ["https://huevsite.io/", "https://huevsite.io/precios?x=1&y=2"]);
});

test("drops other hosts, rewrites www to the apex, and chunks the payload", () => {
  const urls = [
    "https://huevsite.io/builders",
    "https://www.huevsite.io/explore",
    "https://huevsite.io/builders",
    "https://creatibro.com/",
    "not a url",
  ];
  assert.deepEqual(urlsForIndexNow(urls), ["https://huevsite.io/builders", "https://huevsite.io/explore"]);
  const many = Array.from({ length: 10_001 }, (_, i) => `https://huevsite.io/u${i}`);
  const payloads = indexNowPayloads(many);
  assert.equal(payloads.length, 2);
  assert.equal(payloads[0].urlList.length, 10_000);
  assert.equal(payloads[1].urlList.length, 1);
  assert.equal(payloads[0].host, "huevsite.io");
  assert.equal(payloads[0].key, INDEXNOW_KEY);
  assert.equal(payloads[0].keyLocation, `https://huevsite.io/${INDEXNOW_KEY}.txt`);
});

test("ping posts each batch and accepts 200 or 202", async () => {
  const calls: { url: string; body: string }[] = [];
  const results = await pingIndexNow(
    ["https://huevsite.io/", "https://example.com/nope"],
    {
      endpoint: "https://api.indexnow.org/indexnow",
      fetchImpl: async (input, init) => {
        calls.push({ url: input, body: String(init?.body) });
        return new Response("", { status: calls.length === 1 ? 200 : 202 });
      },
    },
  );
  assert.equal(calls.length, 1);
  const body = JSON.parse(calls[0].body);
  assert.deepEqual(body.urlList, ["https://huevsite.io/"]);
  assert.deepEqual(results, [{ status: 200, count: 1 }]);
});
