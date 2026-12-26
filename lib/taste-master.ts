import type { BlockData, BlockType } from "./profile-types";
import { sanitizeBlockData } from "./safe-url";

export const PITCH_MIN = 20;
export const PITCH_MAX = 800;
export const SUGGESTION_NOTE_MAX = 500;
export const SUGGESTION_BLOCK_MAX = 40;
export const SUGGESTION_JSON_MAX = 200_000;

const BLOCK_TYPES = new Set<BlockType>([
  "hero",
  "building",
  "github",
  "project",
  "stack",
  "metric",
  "social",
  "community",
  "writing",
  "cv",
  "media",
  "certification",
  "achievement",
  "collab",
  "custom",
]);

const LAYOUT_KEYS = new Set([
  "id",
  "type",
  "order",
  "col_span",
  "row_span",
  "visible",
  "mobileOrder",
  "visibleOn",
]);

export type SuggestionBlock = {
  type: BlockType;
  data: Record<string, unknown>;
  visible: boolean;
  order: number;
  colSpan: number;
  rowSpan: number;
};

export function parsePitch(value: unknown): { ok: true; pitch: string } | { ok: false; error: string } {
  if (typeof value !== "string") return { ok: false, error: "Contanos en un párrafo por qué querés sugerir estructuras." };
  const pitch = value.trim();
  if (pitch.length < PITCH_MIN) return { ok: false, error: `La postulación necesita al menos ${PITCH_MIN} caracteres.` };
  if (pitch.length > PITCH_MAX) return { ok: false, error: `La postulación puede tener hasta ${PITCH_MAX} caracteres.` };
  return { ok: true, pitch };
}

export function parseSuggestionNote(value: unknown): { ok: true; note: string } | { ok: false; error: string } {
  if (value == null || value === "") return { ok: true, note: "" };
  if (typeof value !== "string") return { ok: false, error: "La nota tiene que ser texto." };
  const note = value.trim();
  if (note.length > SUGGESTION_NOTE_MAX) return { ok: false, error: `La nota puede tener hasta ${SUGGESTION_NOTE_MAX} caracteres.` };
  return { ok: true, note };
}

function asSpan(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 4) return fallback;
  return n;
}

export function parseSuggestionBlocks(value: unknown): { ok: true; blocks: SuggestionBlock[] } | { ok: false; error: string } {
  if (!Array.isArray(value) || value.length === 0) {
    return { ok: false, error: "La sugerencia necesita al menos un bloque." };
  }
  if (value.length > SUGGESTION_BLOCK_MAX) {
    return { ok: false, error: `Una sugerencia puede tener hasta ${SUGGESTION_BLOCK_MAX} bloques.` };
  }
  const blocks: SuggestionBlock[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, error: "Hay un bloque que no se puede leer." };
    }
    const row = item as Record<string, unknown>;
    const type = row.type;
    if (typeof type !== "string" || !BLOCK_TYPES.has(type as BlockType)) {
      return { ok: false, error: "Hay un tipo de bloque que no existe en huevsite." };
    }
    const data = row.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, error: "A un bloque le faltan los datos." };
    }
    blocks.push({
      type: type as BlockType,
      data: sanitizeBlockData(data as Record<string, unknown>),
      visible: row.visible !== false,
      order: blocks.length,
      colSpan: asSpan(row.colSpan ?? row.col_span, 1),
      rowSpan: asSpan(row.rowSpan ?? row.row_span, 1),
    });
  }
  if (JSON.stringify(blocks).length > SUGGESTION_JSON_MAX) {
    return { ok: false, error: "La sugerencia es demasiado grande." };
  }
  return { ok: true, blocks };
}

export function blockToSuggestion(block: BlockData, order: number): SuggestionBlock {
  const data: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(block)) {
    if (!LAYOUT_KEYS.has(key)) data[key] = value;
  }
  return {
    type: block.type,
    data: sanitizeBlockData(data),
    visible: block.visible !== false,
    order,
    colSpan: block.col_span || 1,
    rowSpan: block.row_span || 1,
  };
}

export function suggestionToPreviewBlock(block: SuggestionBlock, index: number): BlockData {
  return {
    ...block.data,
    id: `sugerencia-${index}`,
    type: block.type,
    order: block.order,
    col_span: block.colSpan,
    row_span: block.rowSpan,
    visible: block.visible,
    visibleOn: "both",
  } as BlockData;
}

export function blankSuggestionBlock(type: BlockType, order: number): SuggestionBlock {
  const base = { visible: true, order, colSpan: 1, rowSpan: 1 };
  switch (type) {
    case "project":
      return {
        ...base,
        type,
        colSpan: 1,
        rowSpan: 2,
        data: {
          title: "Proyecto nuevo",
          description: "",
          link: "",
          stack: [],
          display: "media",
          status: "building",
          showStatus: true,
        },
      };
    case "media":
      return { ...base, type, rowSpan: 2, data: { url: "", title: "", description: "", link: "" } };
    case "hero":
      return { ...base, type, colSpan: 2, rowSpan: 2, data: { name: "", tagline: "", description: "", roles: [] } };
    case "github":
      return { ...base, type, rowSpan: 2, data: { username: "", stats: { stars: 0, repos: 0, followers: 0 } } };
    case "social":
      return { ...base, type, data: { links: [] } };
    case "stack":
      return { ...base, type, data: { items: [] } };
    case "writing":
      return { ...base, type, data: { posts: [] } };
    case "building":
      return { ...base, type, data: { project: "En construcción", description: "", stack: [] } };
    case "custom":
      return { ...base, type, data: { label: "Link", title: "Nuevo link", description: "", link: "" } };
    default:
      return { ...base, type, data: { title: "", description: "" } };
  }
}

export function isMissingSchema(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "42703" || error.code === "PGRST205" || error.code === "PGRST204") {
    return true;
  }
  return /does not exist|schema cache|Could not find the/i.test(error.message || "");
}

/** El mail sale solo con el flag explícito y fuera de tests. */
export function shouldSendTasteEmail(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV === "test") return false;
  if (env.TASTE_MASTER_SEND_EMAIL !== "1") return false;
  return Boolean(env.RESEND_API_KEY);
}
