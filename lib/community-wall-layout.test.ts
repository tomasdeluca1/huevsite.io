import assert from "node:assert/strict";
import { test } from "node:test";
import { getCommunityWallTiles, NARROW_WALL, WIDE_WALL } from "./community-wall-layout";

test("pairs the two deterministic wall positions for each builder from the inner ring out", () => {
  assert.deepEqual(getCommunityWallTiles(0), []);
  const tiles = getCommunityWallTiles(70);
  assert.equal(tiles.length, 70);
  for (const [breakpoint, { size, rx, ry }] of [["narrow", NARROW_WALL], ["wide", WIDE_WALL]] as const) {
    let previousDistance = 1;
    const positions = new Set<string>();
    for (const tile of tiles) {
      const { left, top, opacity } = tile[breakpoint];
      const distance = ((left + size / 2) / rx) ** 2 + ((top + size / 2) / ry) ** 2;
      assert.ok(distance >= previousDistance - Number.EPSILON * 4);
      assert.equal(opacity, Math.max(0.35, 1 - (distance - 1) * 0.09));
      positions.add(`${left},${top}`);
      previousDistance = distance;
    }
    assert.equal(positions.size, 70);
  }
});
