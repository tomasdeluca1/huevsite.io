import assert from "node:assert/strict";
import test from "node:test";
import {
  botwBlockFor,
  isBotEmail,
  personalSummaryCronDecision,
  personalSummarySkipReason,
  personalSummarySubject,
} from "./personal-weekly-summary";

const now = new Date("2027-01-15T16:00:00Z");
const profile = {
  id: "u1",
  username: "luz",
  name: "Luz",
  community_digest_unsubscribed: false,
  is_onboarding_test_user: false,
};

test("recipients need a recent login and a profile, and skip bots, owners, tests, unsubscribes and suppressions", () => {
  const suppressed = new Set(["bounce@example.com"]);
  const base = { user: { id: "u1", email: "luz@example.com", last_sign_in_at: "2027-01-10T00:00:00Z" }, profile, suppressed, now };
  assert.equal(personalSummarySkipReason(base), null);
  assert.equal(personalSummarySkipReason({ ...base, user: { ...base.user, last_sign_in_at: "2026-11-01T00:00:00Z" } }), "inactive");
  assert.equal(personalSummarySkipReason({ ...base, profile: null }), "no_profile");
  assert.equal(personalSummarySkipReason({ ...base, user: { ...base.user, email: "bot@mail.grokbot.com" } }), "bot");
  assert.equal(personalSummarySkipReason({ ...base, profile: { ...profile, username: "tomidelu" } }), "owner");
  assert.equal(personalSummarySkipReason({ ...base, profile: { ...profile, username: "studio" } }), "owner");
  assert.equal(personalSummarySkipReason({ ...base, profile: { ...profile, is_onboarding_test_user: true } }), "test_account");
  assert.equal(personalSummarySkipReason({ ...base, profile: { ...profile, community_digest_unsubscribed: true } }), "unsubscribed");
  assert.equal(personalSummarySkipReason({ ...base, user: { ...base.user, email: "bounce@example.com" } }), "suppressed");
  assert.equal(isBotEmail("hola@mail.grokbot.com"), true);
});

test("the cron stays off unless the flag is on, except dry-run and test_email", () => {
  assert.equal(personalSummaryCronDecision({ now, enabled: false, dryRun: false, testEmail: null, force: false }).reason, "flag_off");
  assert.equal(personalSummaryCronDecision({ now, enabled: false, dryRun: true, testEmail: null, force: false }).run, true);
  assert.equal(personalSummaryCronDecision({ now, enabled: false, dryRun: false, testEmail: "tomi@example.com", force: false }).send, true);
  assert.equal(personalSummaryCronDecision({ now: new Date("2027-03-01T00:00:00Z"), enabled: true, dryRun: false, testEmail: null, force: false }).reason, "outside_experiment_window");
  assert.equal(personalSummaryCronDecision({ now, enabled: true, dryRun: false, testEmail: null, force: false }).send, true);
});

test("subject and Build of the Week copy follow the plan variants", () => {
  assert.equal(personalSummarySubject(4), "Tu semana en huevsite: 4 visitas");
  assert.equal(personalSummarySubject(0), "Tu semana en huevsite");
  assert.deepEqual(botwBlockFor({ launch: { title: "Anti Web Slop", votes: 3 }, launches: [], isPro: false, now }), {
    kind: "competing",
    title: "Anti Web Slop",
    votes: 3,
  });
  assert.equal(botwBlockFor({ launch: null, launches: [], isPro: false, now }).kind, "can_launch");
});
