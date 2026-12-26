import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { AWARD_POINTS_PER_WIN, PROJECT_SCORE_TIERS, projectBlockPoints, scoreAwards } from "./builder-score";

test("el primer proyecto suma más que cualquier otro bloque de contenido", () => {
  assert.equal(PROJECT_SCORE_TIERS.high, 200);
  assert.ok(PROJECT_SCORE_TIERS.high > 150);
  assert.equal(projectBlockPoints(1), 200);
});

test("los primeros tres proyectos cobran la tarifa alta y después baja", () => {
  assert.equal(projectBlockPoints(0), 0);
  assert.equal(projectBlockPoints(3), 600);
  assert.equal(projectBlockPoints(4), 640);
  assert.equal(projectBlockPoints(6), 720);
  assert.equal(projectBlockPoints(7), 725);
});

test("un conteo inválido no suma puntos", () => {
  assert.equal(projectBlockPoints(Number.NaN), 0);
  assert.equal(projectBlockPoints(-2), 0);
});

test("los premios del desglose se acumulan por semana ganada", () => {
  const awards = scoreAwards({
    total: 3500,
    breakdown: { awards: { builder_wins: 2, build_wins: 1, points: 3000, points_per_win: 1000 } },
  });
  assert.deepEqual(awards, {
    builderWins: 2, buildWins: 1, builderPoints: 2000, buildPoints: 1000, points: 3000, pointsPerWin: 1000,
  });
});

test("sin la migración de premios el desglose no inventa puntos", () => {
  assert.equal(scoreAwards(null), null);
  assert.equal(scoreAwards({ total: 500, breakdown: { bonus: { score: 50 } } }), null);
});

test("la constante de premios coincide con la migración, en el score y en el desglose", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261226030000_builder_score_awards.sql", import.meta.url), "utf8");
  assert.equal(sql.split(`(v_builder_wins + v_build_wins) * ${AWARD_POINTS_PER_WIN}`).length - 1, 2);
  assert.ok(sql.includes(`'points_per_win', ${AWARD_POINTS_PER_WIN}`));
  for (const role of ["PUBLIC", "anon", "authenticated"]) {
    assert.ok(sql.includes(`REVOKE EXECUTE ON FUNCTION public.recompute_builder_score(UUID) FROM ${role}`));
  }
  assert.ok(sql.includes("GRANT EXECUTE ON FUNCTION public.recompute_builder_score(UUID) TO service_role"));
});
