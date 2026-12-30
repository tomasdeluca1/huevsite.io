import assert from "node:assert/strict";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { measureJavaScript, summarize } from "./metrics.mjs";
import { collectLayoutShifts } from "./layout-shifts.mjs";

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
  assert.deepEqual(summary.performance, { median: 97, min: 55, max: 99, p25: 96, p75: 98 });
  assert.equal(summary.jsGzipKB, null);
});

test("15 Lighthouse scores use interpolated quartiles", () => {
  const runs = Array.from({ length: 15 }, (_, i) => ({ performance: 99 - i }));
  assert.deepEqual(summarize(runs).performance, { median: 92, min: 85, max: 99, p25: 88.5, p75: 95.5 });
});

test("trace preserves all shifts, with unresolvable nodes and no page markup or URLs", async () => {
  const rect = [0, 0, 42, 42];
  const traceEvents = [{ name: "other" }, {
    name: "LayoutShift", ts: 123, args: { data: {
      weighted_score_delta: 1, had_recent_input: true, is_main_frame: true,
      impacted_nodes: [
        { node_id: 10, old_rect: rect, new_rect: rect },
        { node_id: 11, old_rect: rect },
      ],
    } },
  }, { name: "LayoutShift", ts: 456 }];
  const TraceElements = [{ nodeId: 10, node: { selector: "main", snippet: "not retained" } }];
  const audit = { details: { items: [{
    score: 1, node: { selector: "main" },
    subItems: { items: [{ cause: "Web font loaded", extra: { type: "url", value: "not retained" } }] },
  }] } };
  const cdp = { async send(method, args) {
    assert.equal(method, "DOM.resolveNode");
    assert.deepEqual(args, { backendNodeId: 11 });
    throw new Error("node removed");
  } };
  assert.deepEqual(await collectLayoutShifts({ Trace: { traceEvents }, TraceElements }, audit, cdp), {
    events: [{
      timestampUs: 123, score: 1, hadRecentInput: true, isMainFrame: true,
      affectedNodes: [
        { selector: "main", previousRect: rect, currentRect: rect },
        { selector: null, previousRect: rect, currentRect: null },
      ],
    }, { timestampUs: 456, score: null, hadRecentInput: null, isMainFrame: null, affectedNodes: [] }],
    audit: [{ score: 1, selector: "main", possibleCauses: [{ cause: "Web font loaded", selector: null }] }],
  });
});
