import assert from "node:assert/strict";
import test from "node:test";
import {
  blankSuggestionBlock,
  blockToSuggestion,
  isMissingSchema,
  parsePitch,
  parseSuggestionBlocks,
  parseSuggestionNote,
  shouldSendTasteEmail,
  suggestionToPreviewBlock,
} from "./taste-master";
import type { BlockData } from "./profile-types";

test("la postulación exige un párrafo y corta el texto largo", () => {
  assert.equal(parsePitch("corto").ok, false);
  assert.equal(parsePitch("  quiero ayudar a otros builders a ordenar el board.  ").ok, true);
  assert.equal(parsePitch("x".repeat(801)).ok, false);
});

test("una sugerencia rechaza tipos inventados, javascript: y boards vacíos", () => {
  assert.equal(parseSuggestionBlocks([]).ok, false);
  assert.equal(parseSuggestionBlocks([{ type: "nope", data: {} }]).ok, false);
  const parsed = parseSuggestionBlocks([
    {
      type: "project",
      data: { title: "Huev", link: "javascript:alert(1)", description: "ok", display: "media" },
      visible: true,
      colSpan: 9,
    },
  ]);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.blocks[0].data.link, "");
  assert.equal(parsed.blocks[0].colSpan, 1);
  assert.equal(parsed.blocks[0].data.display, "media");
});

test("el editor parte de los bloques públicos y no se lleva el id real", () => {
  const source = {
    id: "real-id",
    type: "project",
    order: 2,
    col_span: 1,
    row_span: 2,
    visible: true,
    title: "App",
    description: "",
    link: "https://app.example",
    stack: [],
    display: "media",
  } as BlockData;
  const suggestion = blockToSuggestion(source, 0);
  assert.equal(suggestion.order, 0);
  assert.equal("id" in suggestion.data, false);
  assert.equal(suggestion.data.link, "https://app.example");
  const preview = suggestionToPreviewBlock(suggestion, 0);
  assert.notEqual(preview.id, "real-id");
  assert.equal(preview.type, "project");
});

test("un proyecto nuevo nace en vista media", () => {
  const block = blankSuggestionBlock("project", 1);
  assert.equal(block.data.display, "media");
  assert.equal(block.order, 1);
});

test("la nota es opcional y el mail no sale en tests ni sin el flag", () => {
  assert.deepEqual(parseSuggestionNote(undefined), { ok: true, note: "" });
  assert.equal(parseSuggestionNote("x".repeat(501)).ok, false);
  assert.equal(shouldSendTasteEmail({ NODE_ENV: "test", TASTE_MASTER_SEND_EMAIL: "1", RESEND_API_KEY: "key" }), false);
  assert.equal(shouldSendTasteEmail({ NODE_ENV: "production", RESEND_API_KEY: "key" }), false);
  assert.equal(shouldSendTasteEmail({ NODE_ENV: "production", TASTE_MASTER_SEND_EMAIL: "1", RESEND_API_KEY: "key" }), true);
  assert.equal(isMissingSchema({ code: "PGRST205", message: "schema cache" }), true);
  assert.equal(isMissingSchema(null), false);
});
