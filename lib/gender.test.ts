import assert from "node:assert/strict";
import test from "node:test";
import { normalizeGender } from "./gender";

test("only male and female are stored, anything else is null", () => {
  assert.equal(normalizeGender("male"), "male");
  assert.equal(normalizeGender("female"), "female");
  for (const value of ["", "Male", "otro", null, undefined, 1, {}, ["male"]]) {
    assert.equal(normalizeGender(value), null);
  }
});
