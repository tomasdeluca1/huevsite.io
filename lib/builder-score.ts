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

export function projectBlockPoints(count: number): number {
  const n = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  const high = Math.min(n, PROJECT_SCORE_TIERS.highUntil) * PROJECT_SCORE_TIERS.high;
  const mid =
    Math.max(0, Math.min(n, PROJECT_SCORE_TIERS.midUntil) - PROJECT_SCORE_TIERS.highUntil) *
    PROJECT_SCORE_TIERS.mid;
  const low = Math.max(0, n - PROJECT_SCORE_TIERS.midUntil) * PROJECT_SCORE_TIERS.low;
  return high + mid + low;
}
