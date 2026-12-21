import { applyPatch, planTidy } from "./mcp/layout";
import type { McpBlock } from "./mcp/types";

export const SIZE_PRESETS = [
  { id: "1x1", col: 1, row: 1 },
  { id: "2x1", col: 2, row: 1 },
  { id: "2x2", col: 2, row: 2 },
  { id: "4x2", col: 4, row: 2 },
] as const;

export type LayoutBlock = {
  id: string;
  type?: string;
  order: number;
  col_span: number;
  row_span: number;
  visible?: boolean;
  data?: Record<string, unknown>;
};

export type LayoutSnapshotItem = {
  id: string;
  order: number;
  col_span: number;
  row_span: number;
  visible: boolean;
};

export function clampSpan(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(4, Math.max(1, Math.round(value)));
}

export function snapshotLayout(blocks: Array<Pick<LayoutBlock, "id" | "order" | "col_span" | "row_span" | "visible">>): LayoutSnapshotItem[] {
  return blocks.map((block) => ({
    id: block.id,
    order: block.order,
    col_span: clampSpan(block.col_span || 1),
    row_span: clampSpan(block.row_span || 1),
    visible: block.visible !== false,
  }));
}

export function applyLayoutSnapshot<T extends Pick<LayoutBlock, "id" | "order" | "col_span" | "row_span" | "visible">>(
  blocks: T[],
  snapshot: LayoutSnapshotItem[]
): T[] {
  const byId = new Map(snapshot.map((item) => [item.id, item]));
  return blocks
    .map((block) => {
      const item = byId.get(block.id);
      if (!item) return block;
      return {
        ...block,
        order: item.order,
        col_span: item.col_span,
        row_span: item.row_span,
        visible: item.visible,
      };
    })
    .sort((a, b) => a.order - b.order);
}

function stableData(value: unknown): string {
  if (value == null) return "";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableData).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableData(item)}`).join(",")}}`;
}

export function boardFingerprint(
  blocks: Array<{
    id?: string;
    type: string;
    order: number;
    col_span?: number;
    colSpan?: number;
    row_span?: number;
    rowSpan?: number;
    visible?: boolean;
    data?: unknown;
  }>
): string {
  const rows = [...blocks]
    .map((block, index) => ({
      id: block.id || `${block.type}-${index}`,
      type: block.type,
      order: block.order,
      col: clampSpan(block.col_span ?? block.colSpan ?? 1),
      row: clampSpan(block.row_span ?? block.rowSpan ?? 1),
      visible: block.visible !== false,
      data: stableData(block.data ?? {}),
    }))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  return rows.map((row) => `${row.id}|${row.type}|${row.order}|${row.col}|${row.row}|${row.visible ? 1 : 0}|${row.data}`).join(";");
}

function toMcpBlock(block: LayoutBlock, index: number): McpBlock {
  return {
    id: block.id,
    user_id: "",
    type: block.type || "custom",
    data: block.data || {},
    visible: block.visible !== false,
    sub_site_id: null,
    board_index: 0,
    order: Number.isFinite(block.order) ? block.order : index,
    col_span: clampSpan(block.col_span || 1),
    row_span: clampSpan(block.row_span || 1),
    created_at: "",
  };
}

/** Acomoda un board en estantes de 4 columnas, respetando tamaños actuales. */
export function tidyBoardBlocks<T extends LayoutBlock>(blocks: T[]): T[] {
  const mcp = blocks.map(toMcpBlock);
  const plan = planTidy(mcp, { keepSizes: true });
  return blocks
    .map((block, index) => {
      const next = applyPatch(toMcpBlock(block, index), plan.layout.get(block.id));
      return {
        ...block,
        order: next.order,
        col_span: next.col_span,
        row_span: next.row_span,
        visible: next.visible,
      };
    })
    .sort((a, b) => a.order - b.order);
}
