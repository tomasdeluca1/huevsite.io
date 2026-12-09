import assert from "node:assert/strict";
import test from "node:test";
import {
  NEWSLETTER_OPT_IN_VALUE,
  newsletterOptInRequested,
  newsletterSubscribedForNewProfile,
} from "./newsletter-consent";

test("una alta nueva sin checkbox queda fuera de la newsletter", () => {
  assert.equal(newsletterSubscribedForNewProfile(false), false);
});

test("el checkbox marcado es opt-in explícito para una alta nueva", () => {
  assert.equal(newsletterSubscribedForNewProfile(true), true);
});

test("solo el valor exacto del checkbox cuenta como consentimiento", () => {
  assert.equal(newsletterOptInRequested(NEWSLETTER_OPT_IN_VALUE), true);
  assert.equal(newsletterOptInRequested("1"), true);
  assert.equal(newsletterOptInRequested(null), false);
  assert.equal(newsletterOptInRequested(undefined), false);
  assert.equal(newsletterOptInRequested(""), false);
  assert.equal(newsletterOptInRequested("true"), false);
  assert.equal(newsletterOptInRequested("0"), false);
});
