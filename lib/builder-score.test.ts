import assert from "node:assert/strict";
import test from "node:test";
import { PROJECT_SCORE_TIERS, projectBlockPoints } from "./builder-score";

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
