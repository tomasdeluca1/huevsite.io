// Puntos del bloque de proyecto. Tiene que coincidir con
// supabase/migrations/20261218000000_project_block_score.sql.
// Un proyecto visible es el bloque que más puntúa: 200, por encima
// de GitHub conectado (150).

export const PROJECT_SCORE_TIERS = {
  high: 200,
  highUntil: 3,
  mid: 40,
  midUntil: 6,
  low: 5,
} as const;

/**
 * Puntos por cada premio semanal ganado (Builder of the Week o Build of the Week),
 * acumulables. Tiene que coincidir con
 * supabase/migrations/20261226030000_builder_score_awards.sql.
 */
export const AWARD_POINTS_PER_WIN = 1000;

export type ScoreAwards = {
  builderWins: number;
  buildWins: number;
  builderPoints: number;
  buildPoints: number;
  points: number;
  pointsPerWin: number;
};

/**
 * Premios del JSON de get_builder_score_breakdown. null si la función desplegada
 * todavía no los suma (migración sin aplicar): la UI no muestra puntos que no están.
 */
export function scoreAwards(breakdown: unknown): ScoreAwards | null {
  const awards = (breakdown as { breakdown?: { awards?: Record<string, unknown> } } | null)?.breakdown?.awards;
  if (!awards) return null;
  const count = (value: unknown) => Math.max(0, Math.floor(Number(value) || 0));
  const builderWins = count(awards.builder_wins);
  const buildWins = count(awards.build_wins);
  const pointsPerWin = count(awards.points_per_win) || AWARD_POINTS_PER_WIN;
  return {
    builderWins,
    buildWins,
    builderPoints: builderWins * pointsPerWin,
    buildPoints: buildWins * pointsPerWin,
    points: count(awards.points),
    pointsPerWin,
  };
}

export function projectBlockPoints(count: number): number {
  const n = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  const high = Math.min(n, PROJECT_SCORE_TIERS.highUntil) * PROJECT_SCORE_TIERS.high;
  const mid =
    Math.max(0, Math.min(n, PROJECT_SCORE_TIERS.midUntil) - PROJECT_SCORE_TIERS.highUntil) *
    PROJECT_SCORE_TIERS.mid;
  const low = Math.max(0, n - PROJECT_SCORE_TIERS.midUntil) * PROJECT_SCORE_TIERS.low;
  return high + mid + low;
}
