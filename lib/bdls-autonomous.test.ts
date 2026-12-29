import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_BDLS_AUTO_REVISIONS,
  buildApprovePublishUpdates,
  canAutoRegenerate,
  bdlsCloseReason,
  bdlsCycleEnd,
  bdlsDeadline,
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
    formSubmittedAt: daysAgo(1),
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
    formSubmittedAt: daysAgo(1),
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
    formSubmittedAt: daysAgo(1),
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

test("without a real form submit there is nothing to publish, even with a draft armed", () => {
  const updates = buildApprovePublishUpdates({
    status: "ready",
    formSubmittedAt: null,
    blogPostId: "post-1",
    nowIso: NOW.toISOString(),
  });
  assert.equal(updates.ok, false);
});

const row = {
  status: "invited",
  invited_at: "2026-12-14T03:00:00.000Z", // lunes, corrida de pick-winner
  created_at: null,
  expires_at: null as string | null,
  form_submitted_at: null as string | null,
  builder_review_sent_at: null as string | null,
  builder_approved_at: null as string | null,
};

test("without expires_at the cycle closes on Friday 19:00 UTC, with at least 3 days to answer", () => {
  const deadline = (invited_at: string) => {
    assert.deepEqual(bdlsDeadline({ ...row, invited_at }), bdlsCycleEnd({ ...row, invited_at }));
    return bdlsDeadline({ ...row, invited_at })?.toISOString();
  };
  assert.equal(deadline("2026-12-14T03:00:00.000Z"), "2026-12-18T19:00:00.000Z");
  assert.equal(deadline("2026-12-15T19:00:00.000Z"), "2026-12-18T19:00:00.000Z");
  assert.equal(deadline("2026-12-15T19:00:01.000Z"), "2026-12-25T19:00:00.000Z");
  assert.equal(deadline("2026-12-17T12:00:00.000Z"), "2026-12-25T19:00:00.000Z");
  assert.equal(deadline("2026-12-19T12:00:00.000Z"), "2026-12-25T19:00:00.000Z");
});

test("expires_at is the deadline when present, before or after that Friday", () => {
  for (const expires_at of ["2026-12-16T10:00:00.000Z", "2027-01-13T03:00:00.000Z"]) {
    const expires = new Date(expires_at);
    assert.deepEqual(bdlsDeadline({ ...row, expires_at }), expires);
    assert.equal(bdlsCloseReason({ ...row, expires_at }, new Date(expires.getTime() - 1)), null);
    assert.equal(bdlsCloseReason({ ...row, expires_at }, expires), "no_form");
    // Las 48 horas de gracia no corren el vencimiento.
    const answered = { ...row, expires_at, status: "ready", form_submitted_at: expires_at, builder_review_sent_at: expires_at };
    assert.equal(bdlsCloseReason(answered, expires), "auto_published_no_response");
  }
});

test("a builder who answered on the last minute gets 48 more hours to review", () => {
  const answered = {
    ...row,
    status: "ready",
    form_submitted_at: "2026-12-18T18:50:00.000Z",
    builder_review_sent_at: "2026-12-18T18:55:00.000Z",
  };
  assert.equal(bdlsCloseReason(answered, NOW), null);
  assert.equal(bdlsCloseReason(answered, new Date("2026-12-20T18:55:00.000Z")), "auto_published_no_response");
});

test("only open interviews past their deadline close, each with its reason", () => {
  assert.equal(bdlsCloseReason(row, new Date(NOW.getTime() - 1)), null);
  assert.equal(bdlsCloseReason(row, NOW), "no_form");
  assert.equal(bdlsCloseReason({ ...row, status: "ready" }, NOW), "no_form");
  assert.equal(
    bdlsCloseReason({ ...row, status: "ready", form_submitted_at: daysAgo(3), builder_review_sent_at: daysAgo(3) }, NOW),
    "auto_published_no_response"
  );
  for (const status of ["published", "expired"]) assert.equal(bdlsCloseReason({ ...row, status }, NOW), null);
  assert.equal(bdlsCloseReason({ ...row, builder_approved_at: daysAgo(1) }, NOW), null);
});
