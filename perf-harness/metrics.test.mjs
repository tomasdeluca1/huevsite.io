import assert from "node:assert/strict";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { measureJavaScript, summarize } from "./metrics.mjs";

test("first-load JS includes unique completed JS responses and reports missing bodies", () => {
  const requests = [
    { url: "https://example.test/a", resourceType: "Script", finished: true, statusCode: 200 },
    { url: "https://example.test/b", mimeType: "application/javascript", finished: true, statusCode: 200 },
    { url: "https://example.test/c", resourceType: "Script", finished: false, statusCode: 200 },
    { url: "https://example.test/d", resourceType: "Script", finished: true, statusCode: 302 },
    { url: "https://example.test/e", resourceType: "Image", finished: true, statusCode: 200 },
  ];
  requests.push(requests[0]);
  const first = Buffer.from("const first = 1;");
  const second = Buffer.from("export const second = 2;");
  const bodies = new Map([[requests[0].url, first]]);
  assert.deepEqual(measureJavaScript(requests, bodies), { jsGzipKB: null, scripts: 2, missingScripts: 1 });
  bodies.set(requests[1].url, second);
  assert.deepEqual(measureJavaScript(requests, bodies), {
    jsGzipKB: (gzipSync(first).length + gzipSync(second).length) / 1000,
    scripts: 2,
    missingScripts: 0,
  });
});

test("summary preserves the median and full spread, without treating missing values as zero", () => {
  const runs = [55, 98, 97, 99, 96].map(performance => ({ performance, jsGzipKB: 1 }));
  runs[4].jsGzipKB = null;
  const summary = summarize(runs);
  assert.deepEqual(summary.performance, { median: 97, min: 55, max: 99 });
  assert.equal(summary.jsGzipKB, null);
});
