import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import type { LandingTestimonial } from "@/lib/testimonial-service";
import {
  CTA_HREF,
  CTA_SLOT,
  FACE_CUTOUTS,
  FACE_ORDER,
  NARROW_CANVAS,
  NARROW_SLOTS,
  WIDE_CANVAS,
  WIDE_SLOTS,
  boardFaces,
  buildBoard,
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

test("the empty magnet fits the stage and does not cover any face", () => {
  const stages = [
    { slots: WIDE_SLOTS, cta: CTA_SLOT.wide, w: WIDE_CANVAS.w, h: WIDE_CANVAS.h },
    { slots: NARROW_SLOTS, cta: CTA_SLOT.narrow, w: NARROW_CANVAS.w, h: NARROW_CANVAS.h },
  ];
  for (const stage of stages) {
    const cta = stickerRect(stage.cta, stage.w, stage.h, 1);
    assert.ok(cta.left >= 0 && cta.top >= 0, `cta origin @ ${stage.w}`);
    assert.ok(cta.right <= stage.w && cta.bottom <= stage.h, `cta ${cta.right}x${cta.bottom} @ ${stage.w}x${stage.h}`);
    FACE_ORDER.forEach((username, i) => {
      const cut = FACE_CUTOUTS[username];
      const face = stickerRect(stage.slots[i], stage.w, stage.h, cut.height / cut.width);
      const overlap = cta.left < face.right && face.left < cta.right && cta.top < face.bottom && face.top < cta.bottom;
      assert.equal(overlap, false, `cta covers ${username} @ ${stage.w}`);
    });
  }
  assert.equal(CTA_HREF, "/testimonio");
});

function withFace(username: string, w = 360, h = 512): LandingTestimonial {
  return { ...person(username), face: { src: `https://cdn.test/${username}.webp`, width: w, height: h } };
}

test("a new testimonial with a generated face joins the board below the curated ones", () => {
  const board = buildBoard([person("tomidelu"), withFace("newbuilder"), person("noface")]);
  assert.deepEqual(board.faces.map((f) => f.testimonial.username), ["tomidelu", "newbuilder"]);
  assert.equal(board.faces[1].cutout.src, "https://cdn.test/newbuilder.webp");
  assert.ok(board.wideH > WIDE_CANVAS.h && board.narrowH > NARROW_CANVAS.h);
});

test("a curated cutout wins over a generated one", () => {
  const board = buildBoard([withFace("celizin")]);
  assert.equal(board.faces[0].cutout, FACE_CUTOUTS.celizin);
  assert.equal(board.wideH, WIDE_CANVAS.h);
});

test("with many new faces nothing leaves the stage and nobody overlaps the flow", () => {
  const extras = Array.from({ length: 23 }, (_, i) => withFace(`builder${i}`, 300 + (i % 5) * 40, 512));
  const board = buildBoard([...FACE_ORDER.map((u) => person(u)), ...extras]);
  assert.equal(board.faces.length, FACE_ORDER.length + extras.length);
  for (const [mode, W, H] of [["wide", WIDE_CANVAS.w, board.wideH], ["narrow", NARROW_CANVAS.w, board.narrowH]] as const) {
    const rects = board.faces.map((f) => stickerRect(f[mode], W, H, f.cutout.height / f.cutout.width));
    const cta = stickerRect(board.cta[mode], W, H, 1);
    for (const r of [...rects, cta]) {
      assert.ok(r.left >= -1 && r.top >= -1, `${mode} origin`);
      assert.ok(r.right <= W + 1 && r.bottom <= H + 1, `${mode} ${r.right}x${r.bottom} > ${W}x${H}`);
    }
    // Las caras nuevas y el "+" no se pisan entre sí ni con las curadas.
    const flow = [...rects.slice(FACE_ORDER.length), cta];
    const all = [...rects, cta];
    flow.forEach((a) => {
      all.forEach((b) => {
        if (a === b) return;
        const overlap = a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2;
        assert.equal(overlap, false, `${mode} overlap`);
      });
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
