import assert from "node:assert/strict";
import test from "node:test";
import { postLoginPath } from "@/lib/post-login-path";

test("a logged-in visitor on /login?next=/testimonio lands on the testimonial form", () => {
  assert.equal(postLoginPath("/testimonio"), "/testimonio");
  assert.equal(postLoginPath("/onboarding?claim=tomi"), "/onboarding?claim=tomi");
});

test("missing, external or looping next falls back to the dashboard", () => {
  assert.equal(postLoginPath(null), "/dashboard");
  assert.equal(postLoginPath("https://evil.com"), "/dashboard");
  assert.equal(postLoginPath("//evil.com"), "/dashboard");
  assert.equal(postLoginPath("/login?next=/login"), "/dashboard");
});
