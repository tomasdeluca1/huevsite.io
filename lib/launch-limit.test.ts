import assert from "node:assert/strict";
import { test } from "node:test";
import { formatLaunchDate, launchLiveAt, launchQuotas, launchWeekError, weeklyLaunchQuota, weeklyLimitMessage, type LaunchSlot } from "./launch-limit";
import { currentLaunchWeek } from "./launch-week";

const slot = (launch_week: string, launched_at: string, id = `launch-${launch_week}`): LaunchSlot => ({ id, launch_week, launched_at });

test("the first launch of the week is allowed", () => {
  const quota = weeklyLaunchQuota([], { week: "2026-W52", isPro: true });
  assert.deepEqual(quota, {
    used: 0, limit: 1, launchWeek: "2026-W52", startsAt: "2026-12-21T00:00:00.000Z",
    blockedBy: null, nextAvailableAt: null, existingLaunchId: null,
  });
});

test("a second launch in the same week is blocked until the next Monday, UTC", () => {
  const quota = weeklyLaunchQuota([slot("2026-W51", "2026-12-15T12:00:00Z")], { week: "2026-W51", isPro: true });
  assert.equal(quota.blockedBy, "weekly_limit");
  assert.equal(quota.nextAvailableAt, "2026-12-21T00:00:00.000Z");
  assert.equal(new Date(quota.nextAvailableAt!).getUTCDay(), 1);
  assert.equal(quota.existingLaunchId, "launch-2026-W51");
});

test("the window is the same ISO week the launches are stored with, Monday to Sunday", () => {
  const sunday = new Date("2026-12-27T23:59:59.999Z");
  const monday = new Date("2026-12-28T00:00:00.000Z");
  const launches = [slot(currentLaunchWeek(sunday), "2026-12-21T00:00:00Z")];
  assert.equal(weeklyLaunchQuota(launches, { now: sunday, isPro: true }).blockedBy, "weekly_limit");
  assert.equal(weeklyLaunchQuota(launches, { now: monday, isPro: true }).blockedBy, null);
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

test("weeks a builder already scheduled are skipped", () => {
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

const status = (launches: LaunchSlot[], isPro: boolean, now = DEC_23) => {
  const { weeklyQuota, nextWeekQuota } = launchQuotas(launches, { isPro, now });
  return { week: weeklyQuota, next: nextWeekQuota };
};

test("quotas: with no launches both weeks are open on every plan", () => {
  for (const isPro of [true, false]) {
    const { week, next } = status([], isPro);
    assert.deepEqual([week.launchWeek, week.blockedBy], ["2026-W52", null]);
    assert.deepEqual([next.launchWeek, next.startsAt, next.blockedBy], ["2026-W53", "2026-12-28T00:00:00.000Z", null]);
  }
});

test("quotas: one this week plus one next week is fine, and each slot points at its own build", () => {
  const thisWeek = slot("2026-W52", "2026-12-22T12:00:00Z");
  const scheduled = slot("2026-W53", "2026-12-28T00:00:00Z");

  const one = status([thisWeek], true);
  assert.deepEqual([one.week.blockedBy, one.week.nextAvailableAt], ["weekly_limit", "2026-12-28T00:00:00.000Z"]);
  assert.equal(one.next.blockedBy, null, "next week is still open");

  const onlyNext = status([scheduled], true);
  assert.equal(onlyNext.week.blockedBy, null, "scheduling does not use up this week");
  assert.equal(onlyNext.next.blockedBy, "weekly_limit");

  const both = status([thisWeek, scheduled], true);
  assert.deepEqual([both.week.existingLaunchId, both.next.existingLaunchId], ["launch-2026-W52", "launch-2026-W53"]);
  assert.equal(both.week.nextAvailableAt, "2027-01-04T00:00:00.000Z");
  assert.equal(both.next.nextAvailableAt, "2027-01-04T00:00:00.000Z");
});

test("quotas: a launch from an earlier week of the month blocks Free until the 1st, and not Pro", () => {
  const launches = [slot("2026-W49", "2026-12-03T12:00:00Z")];
  const { week, next } = status(launches, false);
  assert.deepEqual([week.used, week.blockedBy, week.nextAvailableAt, week.existingLaunchId], [0, "monthly_limit", "2027-01-01T00:00:00.000Z", "launch-2026-W49"]);
  assert.equal(next.blockedBy, "monthly_limit", "Monday the 28th is still December");
  assert.equal(status(launches, true).week.blockedBy, null);
});

test("quotas: on Free a scheduled build counts in the month it goes live, not the one it was created in", () => {
  const dec30 = new Date("2026-12-30T12:00:00Z"); // 2026-W53, la próxima arranca el 4 de enero
  const december = slot("2026-W53", "2026-12-29T12:00:00Z");
  assert.equal(status([december], false, dec30).next.blockedBy, null, "January is a new month");

  const january = slot("2027-W01", "2027-01-04T00:00:00Z");
  assert.equal(status([january], false, dec30).week.blockedBy, null, "December is still open");

  const both = status([december, january], false, dec30);
  assert.equal(both.week.nextAvailableAt, "2027-02-01T00:00:00.000Z", "both months are used");

  // Agendado para el mismo mes: usa el cupo de ese mes también para esta semana.
  const sameMonth = status([slot("2026-W51", "2026-12-14T00:00:00Z")], false, new Date("2026-12-09T12:00:00Z"));
  assert.equal(sameMonth.week.blockedBy, "monthly_limit");
});

test("quotas: last month's launch leaves Free free to submit", () => {
  assert.equal(status([slot("2026-W48", "2026-11-27T12:00:00Z")], false).week.blockedBy, null);
});

test("a scheduled launch is live from its Monday, also if it was stored with the date it was created", () => {
  assert.equal(launchLiveAt({ launch_week: "2026-W53", launched_at: "2026-12-23T12:00:00Z" }), "2026-12-28T00:00:00.000Z");
  assert.equal(launchLiveAt({ launch_week: "2026-W52", launched_at: "2026-12-23T12:00:00Z" }), "2026-12-23T12:00:00Z");
});

test("everyone can target this week and the next one; later weeks are still Pro", () => {
  for (const isPro of [true, false]) {
    const check = (week: unknown) => launchWeekError(week, { isPro, now: DEC_23 });
    assert.equal(check("2026-W52"), null);
    assert.equal(check("2026-W53"), null);
    assert.equal(check("2027-W01"), isPro ? null : "pro_required_to_schedule");
    assert.equal(check("2026-W51"), "past_week");
    for (const junk of ["2026-W99", "basura", 52, {}]) assert.equal(check(junk), "invalid_week");
  }
});

test("the message offers to schedule only when next week is open", () => {
  const { week } = status([slot("2026-W52", "2026-12-22T12:00:00Z")], true);
  assert.match(weeklyLimitMessage(week, DEC_23), /agendarlo desde ahora con week: "2026-W53"/);
  const full = status([slot("2026-W52", "2026-12-22T12:00:00Z"), slot("2026-W53", "2026-12-28T00:00:00Z")], true);
  assert.doesNotMatch(weeklyLimitMessage(full.week, DEC_23), /agendarlo/);
  assert.match(weeklyLimitMessage(full.next, DEC_23), /la próxima semana.*lunes 4 de enero/);
});
