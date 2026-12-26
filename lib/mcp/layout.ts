import type { McpBlock } from "@/lib/mcp/types";
import { isRetiredBlockType } from "@/lib/retired-blocks";
import { readSocialLinks } from "@/lib/social-url";

// Layout de la grilla del perfil público. En escritorio la grilla es de 4
// columnas con grid-auto-flow: dense; en tablet, 2; en celular, 1 (ahí todo se
// apila y el tamaño no importa). Un layout queda prolijo cuando se arma por
// "estantes": cada estante suma exactamente 4 columnas y todos sus bloques
// tienen la misma altura. Con anchos de 1, 2 o 4 eso también cierra en 2 columnas.

export const GRID_COLUMNS = 4;
export const MIN_VISIBLE_BLOCKS = 4;
export const MAX_VISIBLE_BLOCKS = 14;
export const TARGET_VISIBLE_BLOCKS = { min: 6, max: 12 } as const;

export const TIDY_PRESETS = ["balanced", "spotlight", "minimal"] as const;
export type TidyPreset = (typeof TIDY_PRESETS)[number];

export type LayoutPatch = {
  order?: number;
  col_span?: number;
  row_span?: number;
  visible?: boolean;
};

export type LayoutPlan = {
  layout: Map<string, LayoutPatch>;
  data: Map<string, Record<string, unknown>>;
  notes: string[];
};

type Size = [number, number];

// Tamaño base por tipo [columnas, filas] para el preset balanced.
const PRESETS: Record<string, Size> = {
  hero: [4, 2],
  building: [2, 2],
  media: [2, 2],
  github: [2, 2],
  project: [2, 1],
  social: [2, 1],
  stack: [2, 1],
  writing: [2, 1],
  achievement: [2, 1],
  custom: [2, 1],
  collab: [2, 1],
  community: [1, 1],
  certification: [1, 1],
  metric: [1, 1],
  cv: [1, 1],
};

const MINIMAL_PRESETS: Record<string, Size> = {
  hero: [2, 2],
  building: [2, 1],
  media: [2, 1],
  github: [2, 1],
  project: [1, 1],
  social: [2, 1],
  stack: [2, 1],
  writing: [2, 1],
  achievement: [1, 1],
  custom: [2, 1],
  collab: [2, 1],
  community: [1, 1],
  certification: [1, 1],
  metric: [1, 1],
  cv: [1, 1],
};

// Orden de lectura: identidad, lo que está haciendo, proyectos, prueba, contacto.
const PRIORITY: Record<string, number> = {
  hero: 0,
  building: 1,
  project: 2,
  github: 3,
  metric: 4,
  achievement: 5,
  certification: 6,
  media: 7,
  writing: 8,
  stack: 9,
  community: 10,
  collab: 11,
  custom: 12,
  cv: 13,
  social: 14,
};

// Tipos que no tiene sentido mostrar dos veces.
const SINGLETONS = new Set(["hero", "social", "stack", "cv"]);

// Textos de relleno que el dashboard pone al crear un bloque.
const PLACEHOLDERS = new Set([
  "Nombre del proyecto",
  "Descripción breve",
  "Mi proyecto nuevo",
  "Descripción del proyecto",
  "Contanos qué estás haciendo...",
  "Tu nombre",
  "Mi primer post",
  "1k Followers en X",
  "Trabajos Anteriores",
  "AWS Certified Solutions Architect",
]);

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function blockLabel(block: McpBlock): string {
  const data = rec(block.data);
  const firstPost = Array.isArray(data.posts) ? str(rec(data.posts[0]).title) : "";
  const label = str(data.title) || str(data.name) || str(data.project) || str(data.label) || str(data.username) || firstPost;
  return label || block.type;
}

function shortLabel(block: McpBlock, max = 14): string {
  const label = blockLabel(block);
  return label.length <= max ? label : `${label.slice(0, max - 1)}…`;
}

function presetOf(type: string, preset: TidyPreset): Size {
  const table = preset === "minimal" ? MINIMAL_PRESETS : PRESETS;
  return table[type] || [1, 1];
}

function snapCols(cols: number): number {
  if (cols >= 3) return 4;
  return cols <= 1 ? 1 : 2;
}

function contentScore(block: McpBlock): number {
  const data = rec(block.data);
  let score = 0;
  for (const [key, value] of Object.entries(data)) {
    if (key === "board_index") continue;
    if (typeof value === "string" && value.trim() && !PLACEHOLDERS.has(value.trim())) score += 1;
    else if (Array.isArray(value) && value.length > 0) score += 1;
    else if (value && typeof value === "object" && !Array.isArray(value)) score += 1;
  }
  if (block.type === "social") score += usableLinks(data.links).length * 2;
  return score;
}

function usableLinks(value: unknown): Record<string, unknown>[] {
  return readSocialLinks(value).map((link) => ({ ...link }));
}

function duplicateKey(block: McpBlock): string | null {
  if (SINGLETONS.has(block.type)) return block.type;
  if (block.type === "github") {
    const username = str(rec(block.data).username).toLowerCase();
    return username ? `github:${username}` : null;
  }
  return null;
}

function isPlaceholderBlock(block: McpBlock): boolean {
  const data = rec(block.data);
  const main = str(data.title) || str(data.project) || str(data.name);
  return main !== "" && PLACEHOLDERS.has(main);
}

function sizeKey(block: Pick<McpBlock, "col_span" | "row_span">): string {
  return `${block.col_span || 1}x${block.row_span || 1}`;
}

function areaOf(block: Pick<McpBlock, "col_span" | "row_span">): number {
  return Math.max(1, block.col_span || 1) * Math.max(1, block.row_span || 1);
}

type Placed = {
  block: McpBlock;
  row: number;
  col: number;
  cols: number;
  rows: number;
};

function placeBlocks(blocks: McpBlock[], columns = GRID_COLUMNS): { placed: Placed[]; bottom: number; holes: number } {
  const filled: boolean[][] = [];
  const free = (r: number, c: number) => !(filled[r] && filled[r][c]);
  const placed: Placed[] = [];
  let bottom = 0;
  for (const block of blocks) {
    const cols = Math.min(columns, Math.max(1, block.col_span || 1));
    const rows = Math.max(1, block.row_span || 1);
    let done = false;
    for (let r = 0; !done; r++) {
      for (let c = 0; c + cols <= columns && !done; c++) {
        let fits = true;
        for (let dr = 0; dr < rows && fits; dr++) {
          for (let dc = 0; dc < cols && fits; dc++) fits = free(r + dr, c + dc);
        }
        if (!fits) continue;
        for (let dr = 0; dr < rows; dr++) {
          filled[r + dr] = filled[r + dr] || [];
          for (let dc = 0; dc < cols; dc++) filled[r + dr][c + dc] = true;
        }
        placed.push({ block, row: r, col: c, cols, rows });
        bottom = Math.max(bottom, r + rows);
        done = true;
      }
    }
  }
  let holes = 0;
  for (let r = 0; r < bottom; r++) {
    for (let c = 0; c < columns; c++) if (free(r, c)) holes += 1;
  }
  return { placed, bottom, holes };
}

// Huecos en la grilla de 4 columnas, simulando grid-auto-flow: dense.
export function gridHoles(blocks: Array<Pick<McpBlock, "col_span" | "row_span">>, columns = GRID_COLUMNS): number {
  return placeBlocks(blocks as McpBlock[], columns).holes;
}

function cellText(item: Placed | undefined, width: number): string {
  if (!item) return "".padEnd(width, " ");
  const size = `${item.block.col_span || 1}x${item.block.row_span || 1}`;
  const raw = `${item.block.type} ${shortLabel(item.block)} ${size}`;
  if (raw.length <= width) return raw.padEnd(width, " ");
  return raw.slice(0, width);
}

// Dibujo ASCII de la grilla de escritorio: tipo, título corto y colxrow.
export function gridAscii(blocks: McpBlock[], columns = GRID_COLUMNS): string {
  const visible = [...blocks].filter((block) => block.visible).sort((a, b) => a.order - b.order);
  if (visible.length === 0) return "(sin bloques visibles)";
  const { placed, bottom } = placeBlocks(visible, columns);
  const cellW = 18;
  const rule = `+${Array.from({ length: columns }, () => "-".repeat(cellW)).join("+")}+`;
  const lines = [rule];
  for (let r = 0; r < bottom; r++) {
    const starts = placed.filter((item) => item.row === r).sort((a, b) => a.col - b.col);
    const covered = new Set<number>();
    for (const item of placed) {
      if (item.row < r && item.row + item.rows > r) {
        for (let c = item.col; c < item.col + item.cols; c++) covered.add(c);
      }
    }
    const cells: string[] = [];
    let c = 0;
    while (c < columns) {
      const start = starts.find((item) => item.col === c);
      if (start) {
        const width = start.cols * cellW + (start.cols - 1);
        cells.push(cellText(start, width));
        c += start.cols;
        continue;
      }
      if (covered.has(c)) {
        const owner = placed.find((item) => item.col <= c && c < item.col + item.cols && item.row < r && item.row + item.rows > r);
        const span = owner ? owner.col + owner.cols - c : 1;
        const width = span * cellW + (span - 1);
        cells.push(cellText(owner, width));
        c += span;
        continue;
      }
      cells.push("".padEnd(cellW, " "));
      c += 1;
    }
    lines.push(`|${cells.join("|")}|`);
    lines.push(rule);
  }
  return lines.join("\n");
}

export type LayoutIssue = { code: string; message: string; block_ids?: string[] };

export function boardBlocks(blocks: McpBlock[], boardIndex: number): McpBlock[] {
  return blocks
    .filter((block) => block.sub_site_id == null && !isRetiredBlockType(block.type) && (block.board_index ?? 0) === boardIndex)
    .sort((a, b) => a.order - b.order);
}

export function layoutIssues(board: McpBlock[]): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  const visible = board.filter((block) => block.visible);

  const groups = new Map<string, McpBlock[]>();
  for (const block of visible) {
    const key = duplicateKey(block);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) || []), block]);
  }
  for (const [key, group] of Array.from(groups.entries())) {
    if (group.length < 2) continue;
    const type = key.split(":")[0];
    issues.push({
      code: `duplicate_${type}`,
      message: type === "hero"
        ? `Hay ${group.length} bloques de perfil (hero) visibles: la bio aparece repetida.`
        : `Hay ${group.length} bloques ${type} visibles que muestran lo mismo.`,
      block_ids: group.map((block) => block.id),
    });
  }

  if (visible.length > 0 && !visible.some((block) => block.type === "hero")) {
    issues.push({ code: "no_hero", message: "No hay bloque de perfil (hero) visible." });
  } else if (visible[0] && visible[0].type !== "hero") {
    issues.push({ code: "hero_not_first", message: "El bloque de perfil no es el primero de la grilla. Subilo arriba de todo, idealmente a 4x2." });
  }

  const hero = visible.find((block) => block.type === "hero");
  if (hero && (hero.col_span || 1) < 4) {
    issues.push({
      code: "hero_not_wide",
      message: "El hero no ocupa el ancho completo. Dale 4x2 para que abra el board.",
      block_ids: [hero.id],
    });
  }

  const placeholders = visible.filter(isPlaceholderBlock);
  if (placeholders.length > 0) {
    issues.push({
      code: "placeholder",
      message: "Hay bloques visibles con el texto de ejemplo del dashboard. Completalos con contenido real o ocultalos.",
      block_ids: placeholders.map((block) => block.id),
    });
  }

  const emptyLinks = visible.filter(
    (block) => block.type === "social" && Array.isArray(rec(block.data).links) &&
      (rec(block.data).links as unknown[]).length !== usableLinks(rec(block.data).links).length
  );
  if (emptyLinks.length > 0) {
    issues.push({
      code: "empty_links",
      message: "El bloque de redes tiene links vacíos.",
      block_ids: emptyLinks.map((block) => block.id),
    });
  }

  const holes = gridHoles(visible);
  if (holes > 0) {
    issues.push({
      code: "grid_holes",
      message: `La grilla de escritorio tiene ${holes} huecos vacíos. Completá cada estante a 4 columnas.`,
    });
  }

  if (visible.length > 0 && visible.length < MIN_VISIBLE_BLOCKS) {
    issues.push({
      code: "too_few_blocks",
      message: `Hay ${visible.length} bloque(s) visible(s). Un board se lee mejor con al menos ${MIN_VISIBLE_BLOCKS} y, si hay contenido real, entre ${TARGET_VISIBLE_BLOCKS.min} y ${TARGET_VISIBLE_BLOCKS.max}.`,
    });
  }
  if (visible.length > MAX_VISIBLE_BLOCKS) {
    issues.push({
      code: "too_many_blocks",
      message: `Hay ${visible.length} bloques visibles. Bajá a ${MAX_VISIBLE_BLOCKS} o menos: ocultá lo flojo y dejá ${TARGET_VISIBLE_BLOCKS.min}–${TARGET_VISIBLE_BLOCKS.max} con contenido real.`,
    });
  }

  if (visible.length >= MIN_VISIBLE_BLOCKS) {
    const counts = new Map<string, number>();
    for (const block of visible) counts.set(sizeKey(block), (counts.get(sizeKey(block)) || 0) + 1);
    const top = Math.max(...Array.from(counts.values()));
    if (counts.size <= 1 || top / visible.length >= 0.75) {
      issues.push({
        code: "low_variety",
        message: "El board es monótono: hay poca variedad de tamaños y casi todos los bloques miden igual. Combiná un hero ancho, un proyecto grande y piezas más chicas (2x1, 1x1) para dar ritmo.",
      });
    }
  }

  let streakType = "";
  let streak = 0;
  const repeated: McpBlock[] = [];
  for (const block of visible) {
    if (block.type === streakType) streak += 1;
    else {
      streakType = block.type;
      streak = 1;
    }
    if (streak === 4) repeated.push(block);
  }
  if (repeated.length > 0) {
    issues.push({
      code: "repeated_type",
      message: "Hay 4 bloques seguidos del mismo tipo. Intercalá otro tipo o un tamaño distinto para cortar la fila uniforme.",
      block_ids: repeated.map((block) => block.id),
    });
  }

  const oversized = visible.filter((block) => areaOf(block) >= 8 && contentScore(block) === 0);
  if (oversized.length > 0) {
    issues.push({
      code: "oversized_empty",
      message: "Hay un bloque grande (4x2 o más) casi vacío. Completalo con contenido real o achicalo.",
      block_ids: oversized.map((block) => block.id),
    });
  }

  const undersized = visible.filter((block) => areaOf(block) <= 2 && contentScore(block) >= 5);
  if (undersized.length > 0) {
    issues.push({
      code: "undersized_content",
      message: "Hay un bloque chico con demasiado contenido. Agrandalo a 2x2 o sacá texto para que se lea.",
      block_ids: undersized.map((block) => block.id),
    });
  }

  return issues;
}

type Item = { block: McpBlock; cols: number; rows: number };

function sizeFor(block: McpBlock, preset: TidyPreset, leadProject: boolean): Size {
  let [cols, rows] = presetOf(block.type, preset);
  if (block.type === "project" && leadProject) {
    if (preset === "spotlight" || preset === "balanced") return [4, 2];
    return [2, 2];
  }
  if (preset === "spotlight" && block.type === "hero") return [4, 2];
  if (preset === "spotlight" && (block.type === "metric" || block.type === "community" || block.type === "certification" || block.type === "cv")) {
    return [1, 1];
  }
  return [cols, rows];
}

// Arma el layout prolijo de un board. No toca otros boards ni sub-sitios.
// keepSizes: respeta el ancho y alto que eligió la persona (ajustados a 1, 2 o 4
// columnas); si no, usa el tamaño del preset (balanced, spotlight o minimal).
export function planTidy(board: McpBlock[], opts: { keepSizes?: boolean; preset?: TidyPreset } = {}): LayoutPlan {
  const preset: TidyPreset = opts.preset && TIDY_PRESETS.includes(opts.preset) ? opts.preset : "balanced";
  const plan: LayoutPlan = { layout: new Map(), data: new Map(), notes: [] };
  const visible = board.filter((block) => block.visible);
  const hidden = board.filter((block) => !block.visible);

  // 1. Duplicados: queda el más completo (empate: el primero en la grilla).
  const keep: McpBlock[] = [];
  const groups = new Map<string, McpBlock[]>();
  for (const block of visible) {
    const key = duplicateKey(block);
    if (!key) {
      keep.push(block);
      continue;
    }
    groups.set(key, [...(groups.get(key) || []), block]);
  }
  for (const group of Array.from(groups.values())) {
    const ranked = [...group].sort((a, b) => contentScore(b) - contentScore(a) || a.order - b.order);
    keep.push(ranked[0]);
    for (const extra of ranked.slice(1)) {
      plan.layout.set(extra.id, { visible: false });
      plan.notes.push(`Oculto el ${extra.type} duplicado "${blockLabel(extra)}" (queda "${blockLabel(ranked[0])}").`);
    }
  }

  // 2. Links vacíos del bloque de redes.
  for (const block of keep) {
    if (block.type !== "social") continue;
    const data = rec(block.data);
    if (!Array.isArray(data.links)) continue;
    const links = usableLinks(data.links);
    if (links.length !== data.links.length) {
      plan.data.set(block.id, { ...data, links });
      plan.notes.push(`Saco ${data.links.length - links.length} link(s) vacío(s) del bloque de redes.`);
    }
  }

  // 3. Orden de lectura, estable dentro de cada tipo.
  // El primer proyecto es el protagonista: 4x2 en balanced/spotlight, 2x2 en minimal.
  let leadProject = true;
  const queue: Item[] = keep
    .sort((a, b) => (PRIORITY[a.type] ?? 50) - (PRIORITY[b.type] ?? 50) || a.order - b.order)
    .map((block) => {
      const [presetCols, presetRows] = sizeFor(block, preset, block.type === "project" && leadProject);
      if (block.type === "project" && leadProject) leadProject = false;
      return opts.keepSizes
        ? { block, cols: snapCols(block.col_span || 1), rows: Math.min(4, Math.max(1, block.row_span || 1)) }
        : { block, cols: presetCols, rows: presetRows };
    });

  if (!opts.keepSizes) {
    plan.notes.push(
      preset === "spotlight"
        ? "Preset spotlight: hero a lo ancho y proyecto protagonista 4x2."
        : preset === "minimal"
          ? "Preset minimal: composición compacta, hero 2x2 y piezas más chicas."
          : "Preset balanced: hero 4x2, un proyecto estrella 4x2 y bloques secundarios con ritmo."
    );
  }

  // 4. Estantes de 4 columnas. Si el que sigue no entra, busca más adelante uno
  //    que sí; si igual sobra lugar, ensancha bloques del estante (1→2, 2→4).
  const shelves: Item[][] = [];
  while (queue.length > 0) {
    const shelf: Item[] = [queue.shift()!];
    let room = GRID_COLUMNS - shelf[0].cols;
    for (let i = 0; i < queue.length && room > 0 && i < 6; ) {
      if (queue[i].cols <= room) {
        room -= queue[i].cols;
        shelf.push(queue.splice(i, 1)[0]);
      } else {
        i += 1;
      }
    }
    while (room > 0) {
      const one = [...shelf].reverse().find((item) => item.cols === 1);
      if (one) {
        one.cols = 2;
        room -= 1;
        continue;
      }
      const two = [...shelf].reverse().find((item) => item.cols === 2);
      if (two && room >= 2) {
        two.cols = 4;
        room -= 2;
        continue;
      }
      break;
    }
    const height = Math.max(...shelf.map((item) => item.rows));
    for (const item of shelf) item.rows = height;
    shelves.push(shelf);
  }

  // 5. Escribir orden y tamaño. Los ocultos van al final, en su orden.
  let order = 0;
  for (const item of shelves.flat()) {
    const patch: LayoutPatch = {};
    if (item.block.order !== order) patch.order = order;
    if (item.block.col_span !== item.cols) patch.col_span = item.cols;
    if (item.block.row_span !== item.rows) patch.row_span = item.rows;
    if (Object.keys(patch).length > 0) plan.layout.set(item.block.id, patch);
    order += 1;
  }
  const hiddenNow = [...hidden, ...visible.filter((block) => plan.layout.get(block.id)?.visible === false)]
    .sort((a, b) => a.order - b.order);
  for (const block of hiddenNow) {
    if (block.order !== order) plan.layout.set(block.id, { ...(plan.layout.get(block.id) || {}), order });
    order += 1;
  }
  return plan;
}

export function applyPatch(block: McpBlock, patch: LayoutPatch | undefined): McpBlock {
  return patch ? { ...block, ...patch } : block;
}

export function layoutView(board: McpBlock[]) {
  const sorted = [...board].sort((a, b) => a.order - b.order);
  return {
    columns: GRID_COLUMNS,
    blocks: sorted.map((block) => ({
      id: block.id,
      type: block.type,
      label: blockLabel(block),
      visible: block.visible,
      order: block.order,
      col_span: block.col_span,
      row_span: block.row_span,
    })),
    issues: layoutIssues(sorted),
    ascii: gridAscii(sorted),
  };
}
