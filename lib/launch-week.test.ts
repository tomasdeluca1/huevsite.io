import assert from "node:assert/strict";
import { test } from "node:test";
import { addWeeks, compareWeeks, currentLaunchWeek, hasLaunchWeekStarted, launchWeekStartsAt, nextLaunchWeek } from "./launch-week";

test("a week runs from Monday 00:00:00 to Sunday 23:59:59 UTC", () => {
  assert.equal(currentLaunchWeek(new Date("2026-12-20T23:59:59.999Z")), "2026-W51");
  assert.equal(currentLaunchWeek(new Date("2026-12-21T00:00:00.000Z")), "2026-W52");
  assert.equal(currentLaunchWeek(new Date("2026-12-27T23:59:59.999Z")), "2026-W52");
  // Domingo 21:00 en Argentina ya es lunes en UTC.
  assert.equal(currentLaunchWeek(new Date("2026-12-27T21:00:00.000-03:00")), "2026-W53");
});

test("next week starts the following Monday, across the end of the year", () => {
  for (const [now, next, startsAt] of [
    ["2026-12-23T12:00:00Z", "2026-W53", "2026-12-28T00:00:00.000Z"],
    ["2026-12-28T00:00:00Z", "2027-W01", "2027-01-04T00:00:00.000Z"], // 2026 tiene 53 semanas
    ["2027-01-03T23:59:59Z", "2027-W01", "2027-01-04T00:00:00.000Z"], // enero, pero sigue siendo 2026-W53
    ["2027-01-04T00:00:00Z", "2027-W02", "2027-01-11T00:00:00.000Z"],
    ["2027-12-31T12:00:00Z", "2028-W01", "2028-01-03T00:00:00.000Z"], // 2027 tiene 52
  ]) {
    assert.equal(nextLaunchWeek(new Date(now)), next, now);
    assert.equal(launchWeekStartsAt(next), startsAt);
    assert.equal(new Date(startsAt).getUTCDay(), 1);
  }
});

test("a scheduled week starts by itself on Monday 00:00 UTC, not a moment before", () => {
  const started = (week: string, now: string) => hasLaunchWeekStarted(week, new Date(now));
  assert.equal(started("2027-W01", "2027-01-03T23:59:59.999Z"), false);
  assert.equal(started("2027-W01", "2027-01-04T00:00:00.000Z"), true);
  assert.equal(started("2027-W01", "2027-06-01T00:00:00.000Z"), true, "and it stays public");
  for (const junk of ["", "basura", "2026-W99", "2027-W53"]) assert.equal(started(junk, "2030-01-01T00:00:00Z"), false);
});

test("weeks sort as text in chronological order, which is how the queries compare them", () => {
  const weeks = Array.from({ length: 120 }, (_, i) => addWeeks("2025-W40", i));
  assert.deepEqual([...weeks].sort(), weeks);
  assert.ok(weeks.every((week, i) => i === 0 || compareWeeks(weeks[i - 1], week) === -1));
});
