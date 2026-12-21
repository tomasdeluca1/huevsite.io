import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_BDLS_AUTO_REVISIONS,
  buildApprovePublishUpdates,
  canAutoRegenerate,
  followupPendingStep,
  isBdlsFollowupCandidate,
  nextRevisionCount,
} from "./bdls-autonomous";

const NOW = new Date("2026-12-18T19:00:00.000Z"); // Friday 16:00 ART
const DAY = 24 * 60 * 60 * 1000;

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * DAY).toISOString();
}

test("approving a ready interview publishes the linked blog post", () => {
  const nowIso = NOW.toISOString();
  const updates = buildApprovePublishUpdates({
    status: "ready",
    blogPostId: "post-1",
    nowIso,
  });

  assert.equal(updates.ok, true);
  if (!updates.ok) return;
  assert.deepEqual(updates.interview, {
    builder_approved_at: nowIso,
    status: "published",
  });
  assert.deepEqual(updates.blog, {
    is_published: true,
    published_at: nowIso,
  });
});

test("approving without a blog post is rejected", () => {
  const updates = buildApprovePublishUpdates({
    status: "ready",
    blogPostId: null,
    nowIso: NOW.toISOString(),
  });
  assert.equal(updates.ok, false);
  if (updates.ok) return;
  assert.match(updates.error, /blog post/i);
});

test("approving while content is still generating is rejected", () => {
  const updates = buildApprovePublishUpdates({
    status: "generating",
    blogPostId: "post-1",
    nowIso: NOW.toISOString(),
  });
  assert.equal(updates.ok, false);
});

test("automatic regeneration is allowed for the first two change requests", () => {
  assert.equal(MAX_BDLS_AUTO_REVISIONS, 2);
  assert.equal(canAutoRegenerate(0), true);
  assert.equal(canAutoRegenerate(1), true);
  assert.equal(nextRevisionCount(0), 1);
  assert.equal(nextRevisionCount(1), 2);
});

test("automatic regeneration stops after two rounds", () => {
  assert.equal(canAutoRegenerate(2), false);
  assert.equal(canAutoRegenerate(3), false);
});

test("follow-up cron flags interviews from the last 7 days that never submitted the form", () => {
  const row = {
    status: "ready",
    invited_at: daysAgo(3),
    created_at: daysAgo(3),
    form_submitted_at: null,
    builder_review_sent_at: null,
    builder_approved_at: null,
    admin_alerted_at: null,
  };
  assert.equal(isBdlsFollowupCandidate(row, NOW), true);
  assert.equal(followupPendingStep(row), "form");
});

test("follow-up cron flags interviews whose review was sent but not approved", () => {
  const row = {
    status: "ready",
    invited_at: daysAgo(2),
    created_at: daysAgo(2),
    form_submitted_at: daysAgo(2),
    builder_review_sent_at: daysAgo(2),
    builder_approved_at: null,
    admin_alerted_at: null,
  };
  assert.equal(isBdlsFollowupCandidate(row, NOW), true);
  assert.equal(followupPendingStep(row), "review");
});

test("follow-up cron skips published, expired, already alerted, approved, and older than 7 days", () => {
  const base = {
    status: "ready",
    invited_at: daysAgo(2),
    created_at: daysAgo(2),
    form_submitted_at: null as string | null,
    builder_review_sent_at: null as string | null,
    builder_approved_at: null as string | null,
    admin_alerted_at: null as string | null,
  };

  assert.equal(isBdlsFollowupCandidate({ ...base, status: "published" }, NOW), false);
  assert.equal(isBdlsFollowupCandidate({ ...base, status: "expired" }, NOW), false);
  assert.equal(
    isBdlsFollowupCandidate({ ...base, admin_alerted_at: daysAgo(1) }, NOW),
    false
  );
  assert.equal(
    isBdlsFollowupCandidate(
      {
        ...base,
        form_submitted_at: daysAgo(1),
        builder_review_sent_at: daysAgo(1),
        builder_approved_at: daysAgo(1),
      },
      NOW
    ),
    false
  );
  assert.equal(
    isBdlsFollowupCandidate({ ...base, invited_at: daysAgo(8), created_at: daysAgo(8) }, NOW),
    false
  );
});

test("cron-armed Monday drafts without a real form submit still count as pending form", () => {
  // Pipeline pre-fills submitted_at/status=ready; form_submitted_at stays null
  // until the builder actually completes the interview form.
  const row = {
    status: "ready",
    invited_at: daysAgo(4),
    created_at: daysAgo(4),
    form_submitted_at: null,
    builder_review_sent_at: null,
    builder_approved_at: null,
    admin_alerted_at: null,
  };
  assert.equal(isBdlsFollowupCandidate(row, NOW), true);
  assert.equal(followupPendingStep(row), "form");
});
