import assert from "node:assert/strict";
import test from "node:test";
import {
  hasMobileOrder,
  isInMobileProfile,
  moveInMobileOrder,
  sortForMobile,
  stepInMobileOrder,
} from "./mobile-order";

type Block = {
  id: string;
  order: number;
  mobileOrder: number | null;
  type?: string;
  visible?: boolean;
  visibleOn?: "both" | "desktop" | "mobile";
  archived?: boolean;
};

const block = (id: string, order: number, mobileOrder: number | null = null, extra: Partial<Block> = {}): Block => ({
  id,
  order,
  mobileOrder,
  ...extra,
});
const ids = (blocks: Block[]) => sortForMobile(blocks).map((b) => b.id);
const shownIds = (blocks: Block[]) => sortForMobile(blocks).filter((b) => isInMobileProfile(b)).map((b) => b.id);

test("stepping down and up moves the block exactly one place", () => {
  const start = [block("a", 0), block("b", 1), block("c", 2)];
  const down = stepInMobileOrder(start, "a", "down")!;
  assert.deepEqual(ids(down), ["b", "a", "c"]);
  const up = stepInMobileOrder(down, "a", "up")!;
  assert.deepEqual(ids(up), ["a", "b", "c"]);
});

test("the first step fixes the order of the whole board, not just the moved block", () => {
  const start = [block("a", 0), block("b", 1), block("c", 2)];
  assert.equal(hasMobileOrder(start), false);
  const next = stepInMobileOrder(start, "c", "up")!;
  assert.deepEqual(next.map((b) => [b.id, b.mobileOrder]), [["a", 0], ["b", 2], ["c", 1]]);
});

test("a step at either end, or on an unknown block, changes nothing", () => {
  const start = [block("a", 0), block("b", 1)];
  assert.equal(stepInMobileOrder(start, "a", "up"), null);
  assert.equal(stepInMobileOrder(start, "b", "down"), null);
  assert.equal(stepInMobileOrder(start, "nope", "down"), null);
  assert.equal(stepInMobileOrder([], "a", "down"), null);
});

test("a step skips the blocks that phones don't show, so every tap is visible", () => {
  const start = [
    block("a", 0),
    block("desktop", 1, null, { visibleOn: "desktop" }),
    block("hidden", 2, null, { visible: false }),
    block("archived", 3, null, { type: "project", archived: true }),
    block("b", 4),
  ];
  const isShown = (b: Block) => isInMobileProfile(b);
  const down = stepInMobileOrder(start, "a", "down", isShown)!;
  assert.deepEqual(shownIds(down), ["b", "a"]);
  assert.deepEqual(shownIds(stepInMobileOrder(down, "a", "up", isShown)!), ["a", "b"]);
  // Los que no se ven conservan su orden relativo.
  assert.deepEqual(ids(down).filter((id) => id !== "a" && id !== "b"), ["desktop", "hidden", "archived"]);
  assert.equal(stepInMobileOrder(start, "desktop", "down", isShown), null);
});

test("steps work on a mixed board, where new blocks still have no mobile order", () => {
  const start = [block("new", 0), block("x", 1, 0), block("y", 2, 5)];
  assert.deepEqual(ids(start), ["x", "y", "new"]);
  assert.deepEqual(ids(stepInMobileOrder(start, "new", "up")!), ["x", "new", "y"]);
});

test("any run of moves keeps every block once, with positions 0..n-1 and the desktop order intact", () => {
  let board = [block("a", 0), block("b", 1), block("c", 2), block("d", 3)];
  const steps: Array<[string, "up" | "down"]> = [["d", "up"], ["d", "up"], ["a", "down"], ["c", "up"], ["b", "down"]];
  for (const [id, direction] of steps) {
    board = stepInMobileOrder(board, id, direction) ?? board;
    assert.deepEqual(board.map((b) => b.mobileOrder).sort(), [0, 1, 2, 3]);
    assert.deepEqual(board.map((b) => [b.id, b.order]), [["a", 0], ["b", 1], ["c", 2], ["d", 3]]);
  }
});

test("dragging over a neighbor and stepping give the same result, without mutating the input", () => {
  const start = [block("a", 0), block("b", 1), block("c", 2)];
  const copy = structuredClone(start);
  assert.deepEqual(moveInMobileOrder(start, "a", "b"), stepInMobileOrder(start, "a", "down"));
  assert.deepEqual(ids(moveInMobileOrder(start, "a", "c")!), ["b", "c", "a"]);
  assert.deepEqual(ids(moveInMobileOrder(start, "c", "a")!), ["c", "a", "b"]);
  assert.equal(moveInMobileOrder(start, "a", "a"), null);
  assert.deepEqual(start, copy);
});

test("isInMobileProfile follows the public profile rules", () => {
  assert.equal(isInMobileProfile({ type: "hero" }), true);
  assert.equal(isInMobileProfile({ type: "hero", visibleOn: "mobile" }), true);
  assert.equal(isInMobileProfile({ type: "hero", visibleOn: "desktop" }), false);
  // Sin Pro, el perfil público trata todo como "both".
  assert.equal(isInMobileProfile({ type: "hero", visibleOn: "desktop" }, false), true);
  assert.equal(isInMobileProfile({ type: "hero", visible: false }, false), false);
  assert.equal(isInMobileProfile(block("p", 0, null, { type: "project", archived: true }), false), false);
});
