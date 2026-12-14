import assert from "node:assert/strict";
import test from "node:test";
import { hasProAccess } from "./pro-access";
import { getFreeTrialEnd } from "./pro-trial";

test("a new Pro trial expires after exactly seven days", () => {
  const start = new Date("2026-03-27T19:30:00Z");
  assert.equal(getFreeTrialEnd(start).toISOString(), "2026-04-03T19:30:00.000Z");
  assert.equal(start.toISOString(), "2026-03-27T19:30:00.000Z");
});

test("app trial access ends at the expiry timestamp without a paid Pro marker", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-03-27T19:30:00Z") });
  const expiry = getFreeTrialEnd(new Date());
  const profile = { subscription_tier: "free", pro_since: null, free_trial_ends_at: expiry.toISOString() };
  t.mock.timers.setTime(expiry.getTime() - 1);
  assert.equal(hasProAccess(profile), true);
  t.mock.timers.setTime(expiry.getTime());
  assert.equal(hasProAccess(profile), false);
});
