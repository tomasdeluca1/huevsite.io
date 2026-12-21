import assert from "node:assert/strict";
import test from "node:test";
import { shapeStats } from "./public-stats";

const rows = [
  { username: "ana", image: "https://x.co/a.jpg", created_at: "2026-12-21T10:00:00Z" },
  { username: null, image: "https://x.co/b.jpg", created_at: "2026-12-21T09:00:00Z" },
  { username: "beto", image: "", created_at: "2026-12-20T09:00:00Z" },
  ...Array.from({ length: 10 }, (_, i) => ({ username: `u${i}`, image: null, created_at: "2026-12-19T09:00:00Z" })),
];

test("shapeStats arma el payload público", () => {
  const s = shapeStats(382, 12, rows);
  assert.ok(s);
  assert.equal(s.builders, 382);
  assert.equal(s.nuevos7d, 12);
  assert.ok(s.ultimos.length <= 8);
  assert.ok(s.ultimos.every((u) => u.username));
  assert.deepEqual(s.ultimos[0], { username: "ana", avatar: "https://x.co/a.jpg", createdAt: "2026-12-21T10:00:00Z" });
  assert.equal(s.ultimos[1].username, "beto");
  assert.equal(s.ultimos[1].avatar, null);
});

test("shapeStats sin conteo devuelve null", () => {
  assert.equal(shapeStats(null, 3, rows), null);
});

test("shapeStats sin conteo de 7 días usa 0", () => {
  assert.equal(shapeStats(10, null, [])?.nuevos7d, 0);
});
