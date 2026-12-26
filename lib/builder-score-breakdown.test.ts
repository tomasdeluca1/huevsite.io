import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { ScoreBreakdown as ScoreBreakdownView } from "@/components/social/ScoreBreakdown";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import { normalizeScoreBreakdown, PROFILE_BLOCKS_ANCHOR, scoreFormula, type ScoreBreakdown, type ScoreItemKey } from "./builder-score-breakdown";

// Salidas reales de get_builder_score_breakdown para el mismo perfil, antes y después de
// 20261226040000_remove_subsites_from_score.sql (dos sub-sitios con tres bloques).
const WITH_SUB_SITES = {
  total: 4715,
  breakdown: {
    base: { score: 100, details: { has_name: true, has_image: true, tagline_length: 22 } },
    bonus: { score: 150, details: { is_pro: true, is_fresh: true } },
    awards: { points: 3000, build_wins: 2, builder_wins: 1, points_per_win: 1000 },
    content: { score: 1030, details: { has_github: true, project_count: 5, writing_count: 2, building_count: 2, content_diversity_bonus: true } },
    pro_gaming: { score: 270, details: { sub_sites_count: 2, has_custom_domain: true } },
    visibility: { score: 30, details: { unique_visitors_30d: 37 } },
    testimonial: { score: 50, details: { has_testimonial: true } },
    social_given: { score: 35, details: { nominations_given: 1, endorsements_given: 1 } },
    social_received: { score: 50, details: { followers: 1, nominations: 1, endorsements: 1 } },
  },
};
const CURRENT = {
  total: 4505,
  breakdown: {
    ...WITH_SUB_SITES.breakdown,
    content: { score: 940, details: { has_github: true, project_count: 4, writing_count: 1, building_count: 1, content_diversity_bonus: true } },
    pro_gaming: { score: 150, details: { has_custom_domain: true } },
  },
};

const owner = { isOwner: true };
const items = (result: ScoreBreakdown) => result.categories.flatMap((category) => category.items);
const find = (result: ScoreBreakdown, key: ScoreItemKey) => items(result).find((item) => item.key === key);

function assertExactSum(result: ScoreBreakdown | null): asserts result is ScoreBreakdown {
  assert.ok(result);
  const add = (values: number[]) => values.reduce((a, b) => a + b, 0);
  assert.equal(add(result.categories.map((category) => category.points)), result.total);
  for (const category of result.categories) assert.equal(add(category.items.map((item) => item.points)), category.points, category.key);
  for (const value of [result.total, ...items(result).map((item) => item.points)]) assert.ok(Number.isInteger(value));
  const percent = add(result.categories.map((category) => category.percent));
  assert.ok(percent === 100 || percent === 0, `los porcentajes suman ${percent}`);
}

test("el desglose suma el total exacto y cada ítem trae sus puntos reales", () => {
  const result = normalizeScoreBreakdown(CURRENT, owner);
  assertExactSum(result);
  assert.equal(result.total, 4505);
  assert.deepEqual(result.categories.map(({ key, points }) => [key, points]), [
    ["identity", 350], ["blocks", 990], ["community", 165], ["awards", 3000],
  ]);
  assert.deepEqual(find(result, "projects"), { key: "projects", points: 640, count: 4, href: "/dashboard?tab=board" });
  assert.equal(find(result, "builderOfTheWeek")?.points, 1000);
  assert.equal(find(result, "buildOfTheWeek")?.points, 2000);
  assert.equal(find(result, "adjustment"), undefined, "sin diferencia no hay ajuste");
});

test("antes de la migración los sub-sitios caen en el ajuste, sin nombrarlos", () => {
  const result = normalizeScoreBreakdown(WITH_SUB_SITES, owner);
  assertExactSum(result);
  assert.equal(result.total, 4715);
  assert.equal(find(result, "adjustment")?.points, 120);
  assert.doesNotMatch(JSON.stringify(result), /sub_?-?sit/i);
});

test("la suma sigue al puntaje guardado aunque el desglose en vivo sea otro", () => {
  const behind = normalizeScoreBreakdown(CURRENT, { isOwner: true, score: 4455 });
  assertExactSum(behind);
  assert.equal(behind.total, 4455);
  assert.equal(find(behind, "adjustment")?.points, -50);

  const ahead = normalizeScoreBreakdown(CURRENT, { isOwner: true, score: 4600 });
  assertExactSum(ahead);
  assert.equal(find(ahead, "adjustment")?.points, 95);

  // Un ajuste que deja la categoría en negativo no rompe la barra.
  const negative = normalizeScoreBreakdown(CURRENT, { isOwner: true, score: 100 });
  assertExactSum(negative);
  assert.equal(negative.categories.find((category) => category.key === "community")?.percent, 0);
});

test("respeta los mismos tramos y topes que la función SQL", () => {
  const result = normalizeScoreBreakdown({
    breakdown: {
      base: { details: { tagline_length: 10 } },
      content: { details: { project_count: 8, building_count: 5, writing_count: 5 } },
      social_given: { details: { endorsements_given: 40, nominations_given: 9 } },
      visibility: { details: { unique_visitors_30d: 999 } },
    },
  }, owner);
  assertExactSum(result);
  const points = (key: ScoreItemKey) => find(result, key)?.points;
  assert.equal(points("tagline"), 10);
  assert.equal(points("projects"), 730);
  assert.equal(points("building"), 110);
  assert.equal(points("writing"), 70);
  assert.equal(points("givenEndorsements"), 225);
  assert.equal(points("givenNominations"), 100);
  assert.equal(points("visits"), 200);
});

test("quien visita el perfil no ve visitas ni a quién apoyó", () => {
  const result = normalizeScoreBreakdown(CURRENT, { isOwner: false, score: 4505 });
  assertExactSum(result);
  assert.deepEqual(find(result, "activity"), { key: "activity", points: 115, href: "/explore" });
  for (const key of ["visits", "givenEndorsements", "givenNominations", "freshness"] as const) assert.equal(find(result, key), undefined);
  assert.equal(items(result).some((item) => item.count === 37), false);
  assert.equal(items(result).some((item) => item.href.startsWith("/dashboard")), false);
  assert.equal(find(result, "projects")?.href, `#${PROFILE_BLOCKS_ANCHOR}`);
});

test("un payload vacío, con error o roto no muestra NaN", () => {
  for (const payload of [null, undefined, "x", [], {}, { error: "Profile not found" }, { total: 10, breakdown: {} }, { breakdown: null }]) {
    assert.equal(normalizeScoreBreakdown(payload, owner), null);
  }
  const broken = normalizeScoreBreakdown({
    total: "abc",
    breakdown: { base: null, content: { details: { project_count: "2", building_count: -4, writing_count: Number.NaN } }, awards: { builder_wins: null } },
  }, { isOwner: true, score: Number.NaN });
  assertExactSum(broken);
  assert.equal(broken.total, 400);

  const empty = normalizeScoreBreakdown({ total: 0, breakdown: { base: { score: 0, details: {} } } }, owner);
  assertExactSum(empty);
  assert.equal(empty.total, 0);
});

test("cada link va a una ruta que existe", () => {
  const hrefs = [
    ...items(normalizeScoreBreakdown(WITH_SUB_SITES, owner)!),
    ...items(normalizeScoreBreakdown(WITH_SUB_SITES, { isOwner: false })!),
    ...scoreFormula().flatMap((category) => category.items),
  ].map((item) => item.href);
  for (const href of Array.from(new Set(hrefs))) {
    if (href.startsWith("#")) continue;
    assert.ok(existsSync(new URL(`../app${href.split("?")[0]}/page.tsx`, import.meta.url)), href);
  }
  assert.match(readFileSync(new URL("../app/[username]/page.tsx", import.meta.url), "utf8"), /id=\{PROFILE_BLOCKS_ANCHOR\}/);
});

test("todas las categorías, ítems y reglas tienen texto en los dos idiomas", () => {
  const results = [normalizeScoreBreakdown(WITH_SUB_SITES, owner)!, normalizeScoreBreakdown(CURRENT, { isOwner: false })!];
  for (const { shared: { scoreInfo } } of [es, en]) {
    for (const { key } of results[0].categories) assert.ok(scoreInfo.categories[key]);
    for (const { key } of [...results.flatMap(items), ...scoreFormula().flatMap((category) => category.items)]) {
      assert.ok(scoreInfo.items[key], key);
      assert.ok(scoreInfo.rules[key], key);
    }
    assert.doesNotMatch(JSON.stringify(scoreInfo), /—|sub-?sit/i);
  }
});

function render(breakdown: ScoreBreakdown | null, score?: number, baseUrl?: string) {
  return renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: "es", timeZone: "UTC", messages: es as unknown as AbstractIntlMessages,
    children: createElement(ScoreBreakdownView, { breakdown, score, baseUrl, onNavigate: () => {} }),
  }));
}

test("el modal muestra el total, la suma y un link por ítem", () => {
  const result = normalizeScoreBreakdown(CURRENT, owner)!;
  const html = render(result, 4505);
  assert.match(html, /4505/);
  assert.match(html, /= 4505/);
  assert.equal(html.match(/<a /g)?.length, items(result).length);
  assert.equal(html.match(/min-h-11/g)?.length, items(result).length);
  assert.doesNotMatch(html, /NaN|undefined|scoreInfo\./);
});

test("sin desglose muestra la fórmula con sus links y el puntaje si lo tiene", () => {
  const html = render(null, 860);
  assert.match(html, /860/);
  assert.match(html, /\+200 los primeros 3/);
  assert.match(html, /href="\/builders-de-la-semana"/);
  assert.match(html, /href="\/precios"/);
  assert.doesNotMatch(html, /NaN|undefined|scoreInfo\./);
  assert.doesNotMatch(render(null), /Puntaje total/);
});

test("en un dominio propio los links salen a huevsite.io y el ancla queda en la página", () => {
  const html = render(normalizeScoreBreakdown(CURRENT, { isOwner: false }), 4505, "https://huevsite.io");
  assert.match(html, /href="https:\/\/huevsite\.io\/explore"/);
  assert.match(html, /href="#bloques"/);
  assert.doesNotMatch(html, /href="\//);
});

test("la migración saca los sub-sitios del score sin tocar los datos ni los premios", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261226040000_remove_subsites_from_score.sql", import.meta.url), "utf8");
  const code = sql.replace(/^\s*--.*$/gm, "");
  assert.doesNotMatch(code, /sub_sites/);
  assert.doesNotMatch(code, /\b(DROP|DELETE|TRUNCATE|ALTER)\b/i);
  assert.equal(code.split("sub_site_id IS NULL AND board_index = v_published_board").length - 1, 4);
  assert.equal(code.split("(v_builder_wins + v_build_wins) * 1000").length - 1, 2);
  for (const role of ["PUBLIC", "anon", "authenticated"]) {
    assert.ok(code.includes(`REVOKE EXECUTE ON FUNCTION public.recompute_builder_score(UUID) FROM ${role}`));
  }
});
