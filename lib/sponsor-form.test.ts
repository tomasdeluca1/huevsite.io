import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SponsorForm } from "@/app/feed/sponsor/SponsorForm";

test("before hydration the sponsor form cannot submit details in a GET URL", () => {
  const markup = renderToStaticMarkup(createElement(SponsorForm, {
    weeks: [{ value: "2027-W01", label: "4 ene – 10 ene" }],
  }));
  assert.match(markup, /<form\b[^>]*\bmethod="post"/i);
  assert.match(markup, /<form\b[^>]*\baction="\/api\/sponsor\/checkout"/);
  assert.match(markup, /<button\b[^>]*\bdisabled(?:=""|(?=\s|>))[^>]*>Continuar al pago<\/button>/);
  assert.match(markup, /Pegar URL/);
  assert.match(markup, /Subir PNG/);
  assert.match(markup, /<input\b[^>]*name="logo_file"[^>]*accept="image\/png,\.png"[^>]*disabled/);
});
