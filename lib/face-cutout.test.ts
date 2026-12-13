import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { chromaKey, cutoutFromFlatBackground, estimateKey, extractImageDataUrl, parseFaceCheck } from "@/lib/face-cutout";

function canvas(w: number, h: number, bg: [number, number, number]) {
  const px = Buffer.alloc(w * h * 4);
  for (let i = 0; i < px.length; i += 4) {
    px[i] = bg[0];
    px[i + 1] = bg[1];
    px[i + 2] = bg[2];
    px[i + 3] = 255;
  }
  return px;
}

function paintRect(px: Buffer, w: number, x0: number, y0: number, x1: number, y1: number, c: [number, number, number]) {
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
    }
}

test("the key color comes from the border, even if the green is off", () => {
  const px = canvas(40, 40, [20, 240, 30]);
  paintRect(px, 40, 10, 10, 30, 30, [200, 150, 120]);
  assert.deepEqual(estimateKey(px, 40, 40), [20, 240, 30]);
});

test("chroma key drops the green and keeps the skin", () => {
  const px = canvas(40, 40, [0, 255, 0]);
  paintRect(px, 40, 10, 10, 30, 30, [205, 160, 130]);
  const coverage = chromaKey(px, [0, 255, 0]);
  assert.equal(px[3], 0, "corner is transparent");
  const center = (20 * 40 + 20) * 4;
  assert.equal(px[center + 3], 255, "skin stays opaque");
  assert.deepEqual([px[center], px[center + 1], px[center + 2]], [205, 160, 130], "skin color untouched");
  assert.ok(Math.abs(coverage - 0.25) < 0.01, `coverage ${coverage}`);
});

test("a cutout is trimmed to the head and scaled to 512 tall", async () => {
  const px = canvas(400, 500, [0, 255, 0]);
  paintRect(px, 400, 100, 80, 300, 300, [190, 140, 110]);
  paintRect(px, 400, 150, 300, 250, 440, [190, 140, 110]);
  const png = await sharp(px, { raw: { width: 400, height: 500, channels: 4 } }).png().toBuffer();
  const cut = await cutoutFromFlatBackground(png);
  assert.equal(cut.height, 512);
  assert.ok(Math.abs(cut.width - Math.round((200 / 360) * 512)) <= 2, `width ${cut.width}`);
  const meta = await sharp(cut.buffer).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.hasAlpha, true);
});

test("an image the model did not key is rejected", async () => {
  const px = canvas(100, 100, [180, 130, 100]);
  const png = await sharp(px, { raw: { width: 100, height: 100, channels: 4 } }).png().toBuffer();
  await assert.rejects(cutoutFromFlatBackground(png), /coverage/);
});

test("face check only says yes on an explicit true", () => {
  assert.deepEqual(parseFaceCheck('{"face": true, "reason": "clear selfie"}'), { face: true, reason: "clear selfie" });
  assert.equal(parseFaceCheck('```json\n{"face": "yes"}\n```').face, false);
  assert.equal(parseFaceCheck("no idea").face, false);
  assert.equal(parseFaceCheck(undefined).face, false);
});

test("the generated image is read from images[] or content parts", () => {
  const url = "data:image/png;base64,AAAA";
  assert.equal(extractImageDataUrl({ choices: [{ message: { images: [{ image_url: { url } }] } }] }), url);
  assert.equal(extractImageDataUrl({ choices: [{ message: { content: [{ type: "image_url", image_url: { url } }] } }] }), url);
  assert.equal(extractImageDataUrl({ choices: [{ message: { content: "sorry" } }] }), null);
  assert.equal(extractImageDataUrl({ choices: [{ message: { images: [{ image_url: { url: "https://evil" } }] } }] }), null);
});
