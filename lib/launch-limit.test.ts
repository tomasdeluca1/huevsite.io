import assert from "node:assert/strict";
import { test } from "node:test";
import { formatLaunchDate, isWeeklyLimitReached, launchAvailability, weeklyLaunchQuota, weeklyLimitMessage, type LaunchSlot } from "./launch-limit";
import { currentLaunchWeek } from "./launch-week";

const slot = (launch_week: string, launched_at: string, id = `launch-${launch_week}`): LaunchSlot => ({ id, launch_week, launched_at });

test("the first launch of the week is allowed", () => {
  const quota = weeklyLaunchQuota([], { week: "2026-W52", isPro: true });
  assert.deepEqual(quota, { used: 0, limit: 1, launchWeek: "2026-W52", nextAvailableAt: null, existingLaunchId: null });
  assert.equal(isWeeklyLimitReached(quota), false);
});

test("a second launch in the same week is blocked until the next Monday, UTC", () => {
  const quota = weeklyLaunchQuota([slot("2026-W51", "2026-12-15T12:00:00Z")], { week: "2026-W51", isPro: true });
  assert.equal(isWeeklyLimitReached(quota), true);
  assert.equal(quota.nextAvailableAt, "2026-12-21T00:00:00.000Z");
  assert.equal(new Date(quota.nextAvailableAt!).getUTCDay(), 1);
  assert.equal(quota.existingLaunchId, "launch-2026-W51");
});

test("the window is the same ISO week the launches are stored with, Monday to Sunday", () => {
  const sunday = new Date("2026-12-27T23:59:59.999Z");
  const monday = new Date("2026-12-28T00:00:00.000Z");
  const launches = [slot(currentLaunchWeek(sunday), "2026-12-21T00:00:00Z")];
  assert.equal(isWeeklyLimitReached(weeklyLaunchQuota(launches, { week: currentLaunchWeek(sunday), isPro: true })), true);
  assert.equal(isWeeklyLimitReached(weeklyLaunchQuota(launches, { week: currentLaunchWeek(monday), isPro: true })), false);
});

test("the next Monday crosses the end of the year, with 52 and 53 week years", () => {
  // 2026 tiene 53 semanas ISO: la W53 va del 28/12 al 3/1.
  const w52 = weeklyLaunchQuota([slot("2026-W52", "2026-12-22T12:00:00Z")], { week: "2026-W52", isPro: true });
  assert.equal(w52.nextAvailableAt, "2026-12-28T00:00:00.000Z");
  const w53 = weeklyLaunchQuota([slot("2026-W53", "2027-01-02T12:00:00Z")], { week: "2026-W53", isPro: true });
  assert.equal(w53.nextAvailableAt, "2027-01-04T00:00:00.000Z");
  const short = weeklyLaunchQuota([slot("2027-W52", "2027-12-28T12:00:00Z")], { week: "2027-W52", isPro: true });
  assert.equal(short.nextAvailableAt, "2028-01-03T00:00:00.000Z");
});

test("weeks a Pro builder already scheduled are skipped", () => {
  const launches = [slot("2026-W51", "2026-12-15T12:00:00Z"), slot("2026-W52", "2026-12-15T12:05:00Z")];
  const quota = weeklyLaunchQuota(launches, { week: "2026-W51", isPro: true });
  assert.equal(quota.nextAvailableAt, "2026-12-28T00:00:00.000Z");
  assert.equal(quota.existingLaunchId, "launch-2026-W51");
});

test("Free never gets a date the monthly cap would reject", () => {
  // El lunes 14/12 sigue siendo diciembre: recién puede el 1 de enero.
  const early = weeklyLaunchQuota([slot("2026-W50", "2026-12-08T12:00:00Z")], { week: "2026-W50", isPro: false });
  assert.equal(early.nextAvailableAt, "2027-01-01T00:00:00.000Z");
  // Lanzó el lunes 30/11: el cupo de diciembre está libre y manda la semana.
  const crossing = weeklyLaunchQuota([slot("2026-W49", "2026-11-30T12:00:00Z")], { week: "2026-W49", isPro: false });
  assert.equal(crossing.nextAvailableAt, "2026-12-07T00:00:00.000Z");
});

test("dates read naturally in both languages", () => {
  assert.equal(formatLaunchDate("2026-12-28T00:00:00.000Z", "es"), "lunes 28 de diciembre");
  assert.equal(formatLaunchDate("2026-12-28T00:00:00.000Z", "en"), "Monday, December 28");
});

test("the message explains the rule and the return date, without em dashes", () => {
  const quota = weeklyLaunchQuota([slot("2026-W52", "2026-12-22T12:00:00Z")], { week: "2026-W52", isPro: true });
  const message = weeklyLimitMessage(quota, new Date("2026-12-23T12:00:00Z"));
  assert.match(message, /1 producto por builder por semana/);
  assert.match(message, /lunes 28 de diciembre/);
  assert.match(message, /esta semana/);
  assert.equal(message.includes("—"), false);
});

const DEC_23 = new Date("2026-12-23T12:00:00Z"); // 2026-W52

test("availability: with no launches anyone can submit", () => {
  for (const isPro of [true, false]) {
    assert.deepEqual(launchAvailability([], { isPro, now: DEC_23 }), { blockedBy: null, nextAvailableAt: null, existingLaunchId: null });
  }
});

test("availability: the weekly slot blocks every plan and points at the build that holds it", () => {
  const launches = [slot("2026-W52", "2026-12-22T12:00:00Z")];
  const pro = launchAvailability(launches, { isPro: true, now: DEC_23 });
  assert.deepEqual(pro, { blockedBy: "weekly_limit", nextAvailableAt: "2026-12-28T00:00:00.000Z", existingLaunchId: "launch-2026-W52" });
  const free = launchAvailability(launches, { isPro: false, now: DEC_23 });
  assert.equal(free.blockedBy, "weekly_limit");
  assert.equal(free.nextAvailableAt, "2027-01-01T00:00:00.000Z");
});

test("availability: a launch from an earlier week of the month blocks Free until the 1st, and not Pro", () => {
  const launches = [slot("2026-W49", "2026-12-03T12:00:00Z")];
  assert.deepEqual(launchAvailability(launches, { isPro: false, now: DEC_23 }), {
    blockedBy: "monthly_limit", nextAvailableAt: "2027-01-01T00:00:00.000Z", existingLaunchId: "launch-2026-W49",
  });
  assert.equal(launchAvailability(launches, { isPro: true, now: DEC_23 }).blockedBy, null);
});

test("availability: last month's launch leaves Free free to submit", () => {
  assert.equal(launchAvailability([slot("2026-W48", "2026-11-27T12:00:00Z")], { isPro: false, now: DEC_23 }).blockedBy, null);
});
