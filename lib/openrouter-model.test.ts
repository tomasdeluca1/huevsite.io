import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const RETIRED_FLASH = "google/gemini-2.5-flash";
const CURRENT_FLASH = "google/gemini-3.8-flash";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

test("Builder interview JSON generation does not call the retired OpenRouter Flash model", () => {
  const source = read("./openrouter.ts");
  assert.equal(
    source.includes(RETIRED_FLASH),
    false,
    `${RETIRED_FLASH} is no longer served on OpenRouter`,
  );
  assert.equal(source.includes(CURRENT_FLASH), true, `expected ${CURRENT_FLASH}`);
});

test("face cutout vision check does not call the retired OpenRouter Flash model", () => {
  const source = read("./face-cutout.ts");
  assert.equal(
    source.includes(RETIRED_FLASH),
    false,
    `${RETIRED_FLASH} is no longer served on OpenRouter`,
  );
  assert.equal(source.includes(CURRENT_FLASH), true, `expected ${CURRENT_FLASH}`);
});
