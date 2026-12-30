// Lo que comparten las piezas del ranking: el perfil que devuelve
// GET /api/explore y qué número se muestra según el orden elegido.

export interface LbProfile {
  id: string;
  username: string;
  name: string;
  image?: string | null;
  tagline?: string | null;
  accent_color: string;
  pro_since: string | null;
  followers_count?: number;
  nominations_count?: number;
  endorsements_count?: number;
  builder_score?: number;
  github_commits_year?: number;
  github_commits_month?: number;
  is_winner?: boolean;
}

export type PrimaryTab = "score" | "commits" | "followers" | "nominations" | "endorsements";
export type CommitsRange = "year" | "month";
export type RankingSort = Exclude<PrimaryTab, "commits"> | `commits_${CommitsRange}`;

/** The actual `sort` sent to /api/explore: commits expands into year/month. */
export function effectiveSort(tab: PrimaryTab, range: CommitsRange): RankingSort {
  return tab === "commits" ? `commits_${range}` : tab;
}

export function metricOf(p: LbProfile, sort: RankingSort): number {
  switch (sort) {
    case "followers": return p.followers_count || 0;
    case "nominations": return p.nominations_count || 0;
    case "endorsements": return p.endorsements_count || 0;
    case "commits_year": return p.github_commits_year || 0;
    case "commits_month": return p.github_commits_month || 0;
    default: return p.builder_score || 0;
  }
}

/** Una posición del ranking, en el podio o en la lista. */
export interface RankedProps {
  profile: LbProfile;
  rank: number;
  sort: RankingSort;
  isMe: boolean;
}

/** El id del puesto propio, para saltar desde "Tu posición". */
export const MY_RANK_ID = "my-rank";
