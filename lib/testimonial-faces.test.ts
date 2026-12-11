import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import type { LandingTestimonial } from "@/lib/testimonial-service";
import {
  FACE_CUTOUTS,
  FACE_ORDER,
  NARROW_CANVAS,
  NARROW_SLOTS,
  WIDE_CANVAS,
  WIDE_SLOTS,
  boardFaces,
  stickerRect,
  ticketQuote,
} from "@/lib/testimonial-faces";

function person(username: string, quote = `quote-${username}`): LandingTestimonial {
  return { id: `id-${username}`, quote, name: username, username, avatarUrl: null };
}

test("board uses only real testimonials that have a cutout, in the composed order", () => {
  const input = [
    person("tomidelu", "Hice este producto"),
    person("no-such-builder", "invented"),
    person("celizin", "super facil de usar"),
    person("ghost"),
  ];
  const faces = boardFaces(input);
  assert.deepEqual(faces.map((f) => f.testimonial.username), ["celizin", "tomidelu"]);
  assert.equal(faces[1].testimonial.quote, "Hice este producto");
  assert.equal(faces[0].cutout, FACE_CUTOUTS.celizin);
});

test("a featured builder without a cutout stays off the board", () => {
  const faces = boardFaces([person("joacooberardi", "sin foto"), person("celizin", "el huevo")]);
  assert.deepEqual(faces.map((f) => f.testimonial.username), ["celizin"]);
});

test("every composed face has a cached cutout on disk", () => {
  assert.equal(FACE_ORDER.length, WIDE_SLOTS.length);
  assert.equal(FACE_ORDER.length, NARROW_SLOTS.length);
  for (const username of FACE_ORDER) {
    const cut = FACE_CUTOUTS[username];
    assert.ok(cut, username);
    assert.equal(cut.src, `/landing/faces/${username}.webp`);
    const file = path.join(process.cwd(), "public", "landing", "faces", `${username}.webp`);
    assert.equal(existsSync(file), true, file);
    assert.ok(cut.width > 0 && cut.height > 0);
  }
});

test("stickers stay inside the desktop and phone stages", () => {
  const stages = [
    { slots: WIDE_SLOTS, w: WIDE_CANVAS.w, h: WIDE_CANVAS.h },
    { slots: NARROW_SLOTS, w: NARROW_CANVAS.w, h: NARROW_CANVAS.h },
  ];
  for (const stage of stages) {
    FACE_ORDER.forEach((username, i) => {
      const cut = FACE_CUTOUTS[username];
      const rect = stickerRect(stage.slots[i], stage.w, stage.h, cut.height / cut.width);
      assert.ok(rect.left >= -1, `${username} left ${rect.left} @ ${stage.w}`);
      assert.ok(rect.top >= -1, `${username} top ${rect.top}`);
      assert.ok(rect.right <= stage.w + 1, `${username} right ${rect.right} > ${stage.w}`);
      assert.ok(rect.bottom <= stage.h + 1, `${username} bottom ${rect.bottom} > ${stage.h} @ ${stage.w}x${stage.h}`);
    });
  }
});

test("ticket quote keeps the words and collapses whitespace", () => {
  const raw = "Huevsite es el unico producto.\n\ncon hacer tu huevsite salis en X.";
  const flat = ticketQuote(raw);
  assert.equal(flat.includes("\n"), false);
  assert.match(flat, /^Huevsite es el unico producto\. con hacer tu huevsite salis en X\.$/);
  assert.equal(ticketQuote("  hola   "), "hola");
});
