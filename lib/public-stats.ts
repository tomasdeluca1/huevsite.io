/**
 * Stats públicas de la comunidad para huevsite.com (la tarjeta "builders en vivo").
 * Sólo datos que ya son públicos en cada perfil: usuario, foto y fecha de alta.
 */
export type PublicStats = {
  builders: number;
  nuevos7d: number;
  ultimos: { username: string; avatar: string | null; createdAt: string }[];
};

export type StatsRow = { username: string | null; image: string | null; created_at: string };

export const ULTIMOS_MAX = 8;

export function shapeStats(count: number | null, count7d: number | null, rows: StatsRow[]): PublicStats | null {
  if (count === null) return null;
  return {
    builders: count,
    nuevos7d: count7d ?? 0,
    ultimos: rows
      .filter((r): r is StatsRow & { username: string } => Boolean(r.username))
      .slice(0, ULTIMOS_MAX)
      .map((r) => ({ username: r.username, avatar: r.image || null, createdAt: r.created_at })),
  };
}
