import assert from "node:assert/strict";
import test from "node:test";
import {
  SIZE_PRESETS,
  applyLayoutSnapshot,
  boardFingerprint,
  clampSpan,
  snapshotLayout,
  tidyBoardBlocks,
} from "./board-layout";

test("clampSpan deja el tamaño entre 1 y 4", () => {
  assert.equal(clampSpan(0), 1);
  assert.equal(clampSpan(2.4), 2);
  assert.equal(clampSpan(9), 4);
  assert.equal(clampSpan(Number.NaN), 1);
});

test("los presets de tamaño cubren 1x1, 2x1, 2x2 y 4x2", () => {
  assert.deepEqual(
    SIZE_PRESETS.map((preset) => `${preset.col}x${preset.row}`),
    ["1x1", "2x1", "2x2", "4x2"]
  );
});

test("el fingerprint cambia si el board se reordenó o redimensionó", () => {
  const base = [
    { id: "a", type: "hero", order: 0, col_span: 2, row_span: 2, visible: true, data: { name: "Ada" } },
    { id: "b", type: "project", order: 1, col_span: 1, row_span: 2, visible: true, data: { title: "App" } },
  ];
  const same = boardFingerprint(base);
  assert.equal(boardFingerprint(base.map((block) => ({ ...block }))), same);
  assert.notEqual(
    boardFingerprint([
      { ...base[1], order: 0 },
      { ...base[0], order: 1 },
    ]),
    same
  );
  assert.notEqual(boardFingerprint([{ ...base[0], col_span: 4 }, base[1]]), same);
});

test("tidyBoardBlocks ordena la grilla de 4 columnas sin borrar bloques", () => {
  const messy = [
    { id: "p", type: "project", order: 0, col_span: 1, row_span: 1, visible: true, data: { title: "Uno" } },
    { id: "h", type: "hero", order: 1, col_span: 2, row_span: 2, visible: true, data: { name: "Ada" } },
    { id: "g", type: "github", order: 2, col_span: 1, row_span: 2, visible: true, data: { username: "ada" } },
  ];
  const tidy = tidyBoardBlocks(messy);
  assert.equal(tidy.length, 3);
  assert.equal(tidy[0].type, "hero");
  assert.equal(tidy.filter((block) => block.visible !== false).length, 3);
  const visible = tidy.filter((block) => block.visible !== false);
  let rowUsed = 0;
  for (const block of visible) {
    rowUsed += block.col_span;
  }
  assert.ok(visible.every((block) => [1, 2, 4].includes(block.col_span)));
  assert.ok(rowUsed >= 4);
});

test("el snapshot de layout se puede restaurar", () => {
  const blocks = [
    { id: "a", order: 0, col_span: 2, row_span: 2, visible: true },
    { id: "b", order: 1, col_span: 1, row_span: 1, visible: true },
  ];
  const snap = snapshotLayout(blocks);
  const moved = [
    { id: "b", order: 0, col_span: 4, row_span: 2, visible: false },
    { id: "a", order: 1, col_span: 1, row_span: 1, visible: true },
  ];
  const restored = applyLayoutSnapshot(moved, snap);
  assert.deepEqual(
    restored.map((block) => [block.id, block.order, block.col_span, block.row_span, block.visible]),
    [
      ["a", 0, 2, 2, true],
      ["b", 1, 1, 1, true],
    ]
  );
});
