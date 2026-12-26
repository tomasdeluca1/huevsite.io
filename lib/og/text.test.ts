import assert from "node:assert/strict";
import { test } from "node:test";
import { fitText, textWidth, type FitOptions } from "./text";

const BOX: FitOptions = { width: 648, maxLines: 4, max: 92, min: 44 };
const fits = (text: string | string[], box = BOX) => {
  const fitted = fitText(text, box);
  const { size } = fitted;
  const lines = fitted.lines.flat();
  assert.ok(size >= box.min && size <= box.max, `size ${size}`);
  assert.ok(lines.length <= box.maxLines, `${lines.length} lines`);
  for (const line of lines) assert.ok(textWidth(line, size) <= box.width, `"${line}" overflows at ${size}`);
  assert.ok(lines.length * size * (box.lineHeight ?? 1) <= (box.maxHeight ?? Infinity), "too tall");
  return { size, lines, paragraphs: fitted.lines };
};

test("short titles use the largest size and keep every word", () => {
  const { size, lines } = fits("Anti Web Slop");
  assert.equal(size, BOX.max);
  assert.equal(lines.join(" "), "Anti Web Slop");
});

test("longer titles shrink before losing text", () => {
  const title = "Un título bastante más largo que igual tiene que entrar completo en la imagen";
  const { size, lines } = fits(title);
  assert.ok(size < BOX.max);
  assert.equal(lines.join(" "), title);
});

test("text that cannot fit is cut with an ellipsis inside the box", () => {
  const { lines } = fits("palabra ".repeat(80));
  assert.equal(lines.length, BOX.maxLines);
  assert.match(lines[lines.length - 1], /…$/);
});

test("a single endless word never leaves the box", () => {
  const { lines } = fits("W".repeat(200));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /…$/);
});

test("lines are balanced instead of leaving an orphan word", () => {
  const { size, lines } = fits("Explorá a los builders que shippean.", { ...BOX, max: 72 });
  const widths = lines.map((line) => textWidth(line, size));
  assert.ok(Math.min(...widths) > Math.max(...widths) * 0.45, lines.join(" / "));
});

test("empty text, emoji and accents are safe", () => {
  assert.deepEqual(fitText("   ", BOX).lines, []);
  fits("🚀 Lanzó ñandú ¿qué? 日本語のプロダクト");
});

test("the height budget shrinks a title that fits the width but not the frame", () => {
  const title = "Lo que lanzan los builders, votado por builders de toda la región";
  const free = fits(title, { ...BOX, max: 92 });
  const tight = fits(title, { ...BOX, max: 92, maxHeight: 220 });
  assert.ok(tight.size < free.size);
  assert.equal(tight.lines.join(" "), title);
});

test("the second part of a headline starts on its own line", () => {
  const { paragraphs } = fits(["Builders", "de la Semana."]);
  assert.deepEqual(paragraphs, [["Builders"], ["de la Semana."]]);
});
