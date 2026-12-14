import assert from "node:assert/strict";
import test from "node:test";
import { getFreeTrialEnd } from "./pro-trial";

test("a new Pro trial expires after exactly seven days", () => {
  const start = new Date("2026-03-27T19:30:00Z");
  assert.equal(getFreeTrialEnd(start).toISOString(), "2026-04-03T19:30:00.000Z");
  assert.equal(start.toISOString(), "2026-03-27T19:30:00.000Z");
});
