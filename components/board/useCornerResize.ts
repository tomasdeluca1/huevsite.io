"use client";

import { useRef, type PointerEvent } from "react";
import { clampSpan } from "@/lib/board-layout";

export function useCornerResize(
  colSpan: number,
  rowSpan: number,
  onResize: (colSpan: number, rowSpan: number) => void
) {
  const start = useRef<{ x: number; y: number; col: number; row: number; cellW: number; cellH: number } | null>(null);

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const grid = event.currentTarget.closest(".huevsite-grid") as HTMLElement | null;
    const rect = grid?.getBoundingClientRect();
    const columns = grid && getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    const cellW = rect && columns ? rect.width / columns : 120;
    const cellH = 120;
    start.current = { x: event.clientX, y: event.clientY, col: colSpan, row: rowSpan, cellW, cellH };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (!start.current) return;
    const dx = event.clientX - start.current.x;
    const dy = event.clientY - start.current.y;
    const nextCol = clampSpan(start.current.col + Math.round(dx / start.current.cellW));
    const nextRow = clampSpan(start.current.row + Math.round(dy / start.current.cellH));
    if (nextCol !== colSpan || nextRow !== rowSpan) onResize(nextCol, nextRow);
  };

  const onPointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    start.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return { onPointerDown, onPointerMove, onPointerUp };
}
