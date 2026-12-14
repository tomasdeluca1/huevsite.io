import assert from "node:assert/strict";
import test from "node:test";
import { insightsVisitorsCsv } from "./insights-csv";

test("visitor CSV exports hourly UTC buckets and includes zero-traffic periods", () => {
  assert.equal(insightsVisitorsCsv([
    { date: "2026-12-01T15:00:00.000Z", count: 0 },
    { date: "2026-12-01T16:00:00.000Z", count: 3 },
  ], "hour"), "hour_utc,unique_visitors\r\n2026-12-01T15:00:00.000Z,0\r\n2026-12-01T16:00:00.000Z,3\r\n");
});

test("visitor CSV accepts only date buckets and nonnegative integer counts", () => {
  assert.equal(insightsVisitorsCsv([
    { date: "2026-12-01", count: 4 },
    { date: "=1+1", count: 2 },
    { date: "2026-12-02", count: -2 },
  ], "day"), "date_utc,unique_visitors\r\n2026-12-01,4\r\n");
});
