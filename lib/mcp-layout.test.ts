import assert from "node:assert/strict";
import { test } from "node:test";
import {
  gridAscii,
  gridHoles,
  layoutIssues,
  layoutView,
  planTidy,
  type TidyPreset,
} from "./mcp/layout";
import type { McpBlock } from "./mcp/types";

const USER = "11111111-1111-4111-8111-111111111111";

function block(partial: Partial<McpBlock> & Pick<McpBlock, "id" | "type">): McpBlock {
  return {
    user_id: USER,
    data: {},
    visible: true,
    sub_site_id: null,
    board_index: 0,
    order: 0,
    col_span: 1,
    row_span: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    ...partial,
  };
}

function codes(board: McpBlock[]): string[] {
  return layoutIssues(board).map((issue) => issue.code);
}

function applyTidy(board: McpBlock[], preset?: TidyPreset): McpBlock[] {
  const plan = planTidy(board, preset ? { preset } : {});
  return board
    .map((item) => ({ ...item, ...(plan.layout.get(item.id) || {}) }))
    .filter((item) => item.visible)
    .sort((a, b) => a.order - b.order);
}

function richBoard(): McpBlock[] {
  return [
    block({ id: "h", type: "hero", order: 0, data: { name: "Ada", description: "Buildeo herramientas para LATAM." } }),
    block({ id: "b", type: "building", order: 1, data: { project: "Rumbo", description: "App de rutas" } }),
    block({ id: "p1", type: "project", order: 2, data: { title: "Rumbo", description: "Navegación offline", link: "https://rumbo.ar" } }),
    block({ id: "p2", type: "project", order: 3, data: { title: "Notas", description: "Bloc de notas", link: "https://notas.ar" } }),
    block({ id: "g", type: "github", order: 4, data: { username: "ada" } }),
    block({ id: "m", type: "metric", order: 5, data: { label: "MRR", value: "$400" } }),
    block({ id: "s", type: "stack", order: 6, data: { items: ["Next.js", "Postgres"] } }),
    block({ id: "so", type: "social", order: 7, data: { links: [{ platform: "x", url: "https://x.com/ada" }] } }),
  ];
}

test("layoutIssues marca un board con pocos bloques visibles", () => {
  const issues = layoutIssues([
    block({ id: "h", type: "hero", col_span: 4, row_span: 2, data: { name: "Ada", description: "bio" } }),
    block({ id: "p", type: "project", order: 1, col_span: 4, row_span: 2, data: { title: "Rumbo", description: "app" } }),
  ]);
  const few = issues.find((issue) => issue.code === "too_few_blocks");
  assert.ok(few, JSON.stringify(issues));
  assert.match(few!.message, /4/);
  assert.match(few!.message, /bloque/i);
});

test("layoutIssues marca un board con más de 14 bloques visibles", () => {
  const board = [
    block({ id: "h", type: "hero", col_span: 4, row_span: 2, data: { name: "Ada", description: "bio" } }),
    ...Array.from({ length: 14 }, (_, i) =>
      block({
        id: `p${i}`,
        type: "project",
        order: i + 1,
        col_span: 2,
        row_span: 1,
        data: { title: `Proyecto ${i}`, description: "detalle" },
      })
    ),
  ];
  const many = layoutIssues(board).find((issue) => issue.code === "too_many_blocks");
  assert.ok(many, JSON.stringify(codes(board)));
  assert.match(many!.message, /14/);
});

test("layoutIssues marca un board monótono cuando casi todos los bloques miden lo mismo", () => {
  const board = [
    block({ id: "h", type: "hero", col_span: 2, row_span: 1, data: { name: "Ada", description: "bio" } }),
    block({ id: "p1", type: "project", order: 1, col_span: 2, row_span: 1, data: { title: "Uno", description: "a" } }),
    block({ id: "p2", type: "project", order: 2, col_span: 2, row_span: 1, data: { title: "Dos", description: "b" } }),
    block({ id: "p3", type: "project", order: 3, col_span: 2, row_span: 1, data: { title: "Tres", description: "c" } }),
    block({ id: "s", type: "stack", order: 4, col_span: 2, row_span: 1, data: { items: ["Go"] } }),
    block({ id: "so", type: "social", order: 5, col_span: 2, row_span: 1, data: { links: [{ platform: "x", url: "https://x.com/ada" }] } }),
  ];
  const monotone = layoutIssues(board).find((issue) => issue.code === "low_variety");
  assert.ok(monotone, JSON.stringify(codes(board)));
  assert.match(monotone!.message, /tamaño|variedad|igual/i);
});

test("layoutIssues marca un bloque 4x2 vacío como desproporcionado", () => {
  const board = [
    block({ id: "h", type: "hero", col_span: 4, row_span: 2, data: { name: "Ada", description: "bio larga del perfil" } }),
    block({ id: "p", type: "project", order: 1, col_span: 4, row_span: 2, data: {} }),
    block({ id: "m", type: "metric", order: 2, col_span: 1, row_span: 1, data: { label: "Users", value: "10" } }),
    block({ id: "s", type: "stack", order: 3, col_span: 2, row_span: 1, data: { items: ["Rust"] } }),
    block({ id: "so", type: "social", order: 4, col_span: 1, row_span: 1, data: { links: [{ platform: "x", url: "https://x.com/ada" }] } }),
  ];
  const empty = layoutIssues(board).find((issue) => issue.code === "oversized_empty");
  assert.ok(empty, JSON.stringify(codes(board)));
  assert.deepEqual(empty!.block_ids, ["p"]);
  assert.match(empty!.message, /vacío|contenido|4x2|grande/i);
});

test("layoutIssues marca un bloque chico con demasiado contenido", () => {
  const board = [
    block({ id: "h", type: "hero", col_span: 4, row_span: 2, data: { name: "Ada", description: "bio" } }),
    block({
      id: "p",
      type: "project",
      order: 1,
      col_span: 1,
      row_span: 1,
      data: {
        title: "Rumbo",
        description: "Una descripción larga del proyecto estrella con métricas y stack.",
        link: "https://rumbo.ar",
        stack: ["Next.js", "Postgres", "Mapbox"],
        metrics: "1200 usuarios",
        imageUrl: "https://rumbo.ar/og.png",
      },
    }),
    block({ id: "m", type: "metric", order: 2, col_span: 1, row_span: 1, data: { label: "Users", value: "10" } }),
    block({ id: "s", type: "stack", order: 3, col_span: 2, row_span: 1, data: { items: ["Rust"] } }),
  ];
  const cramped = layoutIssues(board).find((issue) => issue.code === "undersized_content");
  assert.ok(cramped, JSON.stringify(codes(board)));
  assert.deepEqual(cramped!.block_ids, ["p"]);
  assert.match(cramped!.message, /chico|contenido|agrand/i);
});

test("layoutIssues no marca variedad ni cantidad en un board equilibrado", () => {
  const board = applyTidy(richBoard(), "balanced");
  const found = codes(board);
  assert.equal(found.includes("low_variety"), false, JSON.stringify(found));
  assert.equal(found.includes("too_few_blocks"), false, JSON.stringify(found));
  assert.equal(found.includes("too_many_blocks"), false, JSON.stringify(found));
  assert.equal(found.includes("grid_holes"), false, JSON.stringify(found));
});

test("tidy balanced pone el hero a lo ancho y un proyecto estrella grande", () => {
  const laid = applyTidy(richBoard(), "balanced");
  const hero = laid.find((item) => item.type === "hero")!;
  const star = laid.find((item) => item.id === "p1")!;
  const secondary = laid.find((item) => item.id === "p2")!;
  assert.equal(laid[0]?.type, "hero");
  assert.equal(hero.col_span, 4);
  assert.ok(hero.row_span >= 2);
  assert.ok(star.col_span * star.row_span > secondary.col_span * secondary.row_span);
  assert.equal(gridHoles(laid), 0);
  const sizes = new Set(laid.map((item) => `${item.col_span}x${item.row_span}`));
  assert.ok(sizes.size >= 2, JSON.stringify(Array.from(sizes)));
});

test("tidy spotlight agranda el proyecto protagonista más que balanced", () => {
  const balanced = applyTidy(richBoard(), "balanced");
  const spotlight = applyTidy(richBoard(), "spotlight");
  const starBalanced = balanced.find((item) => item.id === "p1")!;
  const starSpotlight = spotlight.find((item) => item.id === "p1")!;
  assert.equal(spotlight[0]?.type, "hero");
  assert.ok(starSpotlight.col_span >= 4 || starSpotlight.col_span * starSpotlight.row_span >= 8);
  assert.ok(starSpotlight.col_span * starSpotlight.row_span >= starBalanced.col_span * starBalanced.row_span);
  assert.equal(gridHoles(spotlight), 0);
  assert.equal(gridHoles(spotlight, 2), 0);
});

test("tidy minimal queda más compacto que balanced", () => {
  const balanced = applyTidy(richBoard(), "balanced");
  const minimal = applyTidy(richBoard(), "minimal");
  const area = (board: McpBlock[]) => board.reduce((sum, item) => sum + item.col_span * item.row_span, 0);
  assert.equal(minimal[0]?.type, "hero");
  assert.ok(area(minimal) < area(balanced), `${area(minimal)} vs ${area(balanced)}`);
  assert.equal(gridHoles(minimal), 0);
  assert.equal(gridHoles(minimal, 2), 0);
});

test("tidy sin preset usa balanced", () => {
  const implicit = applyTidy(richBoard());
  const balanced = applyTidy(richBoard(), "balanced");
  assert.deepEqual(
    implicit.map((item) => [item.id, item.col_span, item.row_span, item.order]),
    balanced.map((item) => [item.id, item.col_span, item.row_span, item.order])
  );
});

test("gridAscii dibuja la grilla de 4 columnas con tipo, título corto y tamaño", () => {
  const ascii = gridAscii([
    block({ id: "h", type: "hero", order: 0, col_span: 4, row_span: 2, data: { name: "Ada Lovelace" } }),
    block({ id: "p", type: "project", order: 1, col_span: 2, row_span: 2, data: { title: "Rumbo" } }),
    block({ id: "b", type: "building", order: 2, col_span: 2, row_span: 2, data: { project: "Notas" } }),
    block({ id: "m", type: "metric", order: 3, col_span: 1, row_span: 1, data: { label: "MRR" } }),
    block({ id: "c", type: "certification", order: 4, col_span: 1, row_span: 1, data: { title: "AWS" } }),
    block({ id: "s", type: "stack", order: 5, col_span: 2, row_span: 1, data: { items: ["Go"] } }),
  ]);
  assert.match(ascii, /hero/);
  assert.match(ascii, /Ada/);
  assert.match(ascii, /4x2/);
  assert.match(ascii, /project/);
  assert.match(ascii, /Rumbo/);
  assert.match(ascii, /2x2/);
  assert.match(ascii, /metric/);
  assert.match(ascii, /1x1/);
  const lines = ascii.split("\n").filter((line) => line.includes("|") || line.includes("│"));
  assert.ok(lines.length >= 3, ascii);
  assert.equal(lines.filter((line) => line.includes("hero") && line.includes("4x2")).length, 2, ascii);
});

test("layoutIssues no marca oversized_empty si el bloque grande tiene título", () => {
  const board = [
    block({ id: "h", type: "hero", col_span: 4, row_span: 2, data: { name: "Ada" } }),
    block({ id: "p", type: "project", order: 1, col_span: 4, row_span: 2, data: { title: "Rumbo" } }),
    block({ id: "m", type: "metric", order: 2, col_span: 2, row_span: 1, data: { label: "Users", value: "10" } }),
    block({ id: "s", type: "stack", order: 3, col_span: 2, row_span: 1, data: { items: ["Rust"] } }),
  ];
  assert.equal(codes(board).includes("oversized_empty"), false, JSON.stringify(codes(board)));
});

test("layoutView incluye el preview ASCII y los issues", () => {
  const view = layoutView(richBoard());
  assert.equal(typeof view.ascii, "string");
  assert.match(view.ascii, /hero/);
  assert.ok(Array.isArray(view.issues));
});
