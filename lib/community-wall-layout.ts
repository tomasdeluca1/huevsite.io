type Slot = { x: number; y: number; d: number };
type Layout = { size: number; gap: number; rx: number; ry: number };

export const WIDE_WALL: Layout = { size: 64, gap: 12, rx: 360, ry: 200 };
export const NARROW_WALL: Layout = { size: 44, gap: 8, rx: 150, ry: 196 };

// Los Builders de la Semana llegan primero, en el anillo de adentro.
function hexTiles(count: number, { size, gap, rx, ry }: Layout) {
  const step = size + gap;
  const slots: Slot[] = [];
  const reach = Math.ceil(Math.sqrt(count) * 1.6) + 4;
  for (let row = -reach; row <= reach; row++) {
    for (let col = -reach; col <= reach; col++) {
      const x = (col + (row & 1 ? 0.5 : 0)) * step;
      const y = row * step * 0.88;
      const d = (x / rx) ** 2 + (y / ry) ** 2;
      if (d >= 1) slots.push({ x, y, d });
    }
  }
  return slots.sort((a, b) => a.d - b.d).slice(0, count).map(({ x, y, d }) => ({
    left: x - size / 2,
    top: y - size / 2,
    opacity: Math.max(0.35, 1 - Math.max(0, d - 1) * 0.09),
  }));
}

export function getCommunityWallTiles(count: number) {
  const wide = hexTiles(count, WIDE_WALL);
  return hexTiles(count, NARROW_WALL).map((narrow, i) => ({ narrow, wide: wide[i] }));
}
