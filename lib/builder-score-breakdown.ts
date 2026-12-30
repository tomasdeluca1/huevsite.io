import { AWARD_POINTS_PER_WIN, projectBlockPoints, scoreAwards } from "./builder-score";
import { discoveryHref } from "./discovery-nav";

// Traduce el JSON de get_builder_score_breakdown a lo que muestra el modal de Builder
// Score: cuatro categorías cuyos ítems suman exactamente el puntaje guardado. Los puntos
// salen de los mismos conteos y topes que recompute_builder_score
// (supabase/migrations/20261226040000_remove_subsites_from_score.sql).

export type ScoreCategoryKey = "identity" | "blocks" | "community" | "awards";

export type ScoreItemKey =
  | "photo" | "name" | "tagline" | "pro" | "domain"
  | "projects" | "building" | "writing" | "github" | "diversity" | "testimonial"
  | "endorsements" | "nominations" | "followers" | "givenEndorsements" | "givenNominations"
  | "visits" | "freshness" | "activity" | "adjustment"
  | "builderOfTheWeek" | "buildOfTheWeek";

export interface ScoreItem {
  key: ScoreItemKey;
  points: number;
  href: string;
  /** Cuántos hay (proyectos, seguidores, premios). Solo si el número es público. */
  count?: number;
}

export interface ScoreCategory {
  key: ScoreCategoryKey;
  points: number;
  /** Porción de la barra, entera. Las de todas las categorías suman 100, o 0 si no hay puntos. */
  percent: number;
  items: ScoreItem[];
}

export interface ScoreBreakdown {
  total: number;
  categories: ScoreCategory[];
}

export interface ScoreViewer {
  /** El dueño ve el detalle de visitas y lo que dio. El resto, un solo ítem de actividad. */
  isOwner: boolean;
  /** El puntaje guardado (profiles.builder_score), el que se ve en el perfil. */
  score?: number | null;
}

/** Ancla del board en el perfil público (app/[username]/page.tsx). */
export const PROFILE_BLOCKS_ANCHOR = "bloques";

const EDITOR = "/dashboard?tab=board";
const STATS = "/dashboard?tab=insights";
const EXPLORE = discoveryHref("explore");
const PRICING = "/precios";
const HALL_OF_FAME = "/builders-de-la-semana";

function itemHref(key: ScoreItemKey, isOwner: boolean): string {
  switch (key) {
    case "pro":
    case "domain":
      return PRICING;
    case "testimonial":
      return "/testimonio";
    case "builderOfTheWeek":
      return HALL_OF_FAME;
    case "buildOfTheWeek":
      return `${HALL_OF_FAME}?tab=builds`;
    case "visits":
    case "adjustment":
      return isOwner ? STATS : EXPLORE;
    case "freshness":
      return isOwner ? EDITOR : EXPLORE;
    case "endorsements":
    case "nominations":
    case "followers":
    case "givenEndorsements":
    case "givenNominations":
    case "activity":
      return EXPLORE;
    default:
      return isOwner ? EDITOR : `#${PROFILE_BLOCKS_ANCHOR}`;
  }
}

type Json = Record<string, unknown>;

const record = (value: unknown): Json =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};

/** Entero >= 0. Cualquier otra cosa (null, NaN, "abc", Infinity) cuenta como 0. */
const count = (value: unknown): number => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const sum = (items: { points: number }[]) => items.reduce((total, item) => total + item.points, 0);

/** Los primeros `limit` valen `high` y los que siguen, `low`. */
const tiered = (n: number, limit: number, high: number, low: number) =>
  Math.min(n, limit) * high + Math.max(0, n - limit) * low;

/** Porcentajes enteros que suman 100 (resto mayor). Una categoría en negativo no ocupa barra. */
function percentages(points: number[]): number[] {
  const positive = points.map((value) => Math.max(0, value));
  const total = positive.reduce((a, b) => a + b, 0);
  if (total === 0) return points.map(() => 0);
  const exact = positive.map((value) => (value / total) * 100);
  const result = exact.map(Math.floor);
  const missing = 100 - result.reduce((a, b) => a + b, 0);
  exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index)
    .slice(0, missing)
    .forEach(({ index }) => { result[index] += 1; });
  return result;
}

/**
 * null si no hay desglose para mostrar: RPC caída o cerrada (visitante sin sesión),
 * perfil inexistente o un JSON con otra forma. La UI muestra la fórmula.
 *
 * La suma es exacta por construcción: lo que el desglose trae y no tiene ítem propio
 * (por ejemplo, el puntaje de sub-sitios mientras la migración no esté aplicada), y lo que
 * el puntaje guardado se atrasó respecto del desglose en vivo, va a un ítem de ajuste.
 */
export function normalizeScoreBreakdown(payload: unknown, viewer: ScoreViewer): ScoreBreakdown | null {
  const root = record(payload);
  const sections = record(root.breakdown);
  if (Object.keys(sections).length === 0) return null;
  const details = (section: string) => record(record(sections[section]).details);

  const base = details("base");
  const content = details("content");
  const received = details("social_received");
  const given = details("social_given");
  const bonus = details("bonus");
  const awards = scoreAwards(payload);

  const item = (key: ScoreItemKey, points: number, amount?: number): ScoreItem => ({
    key,
    points,
    href: itemHref(key, viewer.isOwner),
    ...(amount === undefined ? {} : { count: amount }),
  });
  const flag = (key: ScoreItemKey, on: unknown, points: number) => item(key, on === true ? points : 0);

  const taglineLength = count(base.tagline_length);
  const projects = count(content.project_count);
  const building = count(content.building_count);
  const writing = count(content.writing_count);
  const endorsements = count(received.endorsements);
  const nominations = count(received.nominations);
  const followers = count(received.followers);
  const givenEndorsements = count(given.endorsements_given);
  const givenNominations = count(given.nominations_given);
  const visitors = count(details("visibility").unique_visitors_30d);

  const identity = [
    flag("photo", base.has_image, 33),
    flag("name", base.has_name, 33),
    item("tagline", taglineLength > 10 ? 34 : taglineLength > 0 ? 10 : 0),
    flag("pro", bonus.is_pro, 100),
    flag("domain", details("pro_gaming").has_custom_domain, 150),
  ];

  const blocks = [
    item("projects", projectBlockPoints(projects), projects),
    item("building", tiered(building, 3, 30, 10), building),
    item("writing", tiered(writing, 3, 20, 5), writing),
    flag("github", content.has_github, 150),
    flag("diversity", content.content_diversity_bonus, 100),
    flag("testimonial", details("testimonial").has_testimonial, 50),
  ];

  const activity = [
    item("givenEndorsements", Math.min(givenEndorsements, 15) * 15, givenEndorsements),
    item("givenNominations", Math.min(givenNominations, 5) * 20, givenNominations),
    item("visits", Math.min(Math.floor(visitors / 10) * 10, 200), visitors),
    flag("freshness", bonus.is_fresh, 50),
  ];

  const community = [
    item("endorsements", endorsements * 25, endorsements),
    item("nominations", nominations * 15, nominations),
    item("followers", followers * 10, followers),
    // Cuántas visitas tuvo o a quién apoyó es del dueño: afuera va un solo total.
    ...(viewer.isOwner ? activity : [item("activity", sum(activity))]),
  ];

  const weekly = [
    item("builderOfTheWeek", awards?.builderPoints ?? 0, awards?.builderWins ?? 0),
    item("buildOfTheWeek", awards?.buildPoints ?? 0, awards?.buildWins ?? 0),
  ];

  const itemized = sum([...identity, ...blocks, ...community, ...weekly]);
  const total = count(viewer.score) || count(root.total) || itemized;
  if (total !== itemized) community.push(item("adjustment", total - itemized));

  const groups: [ScoreCategoryKey, ScoreItem[]][] = [
    ["identity", identity],
    ["blocks", blocks],
    ["community", community],
    ["awards", weekly],
  ];
  const percents = percentages(groups.map(([, items]) => sum(items)));

  return {
    total,
    categories: groups.map(([key, items], index) => ({ key, items, points: sum(items), percent: percents[index] })),
  };
}

const FORMULA: { key: ScoreCategoryKey; items: ScoreItemKey[] }[] = [
  { key: "identity", items: ["photo", "name", "tagline", "pro", "domain"] },
  { key: "blocks", items: ["projects", "building", "writing", "github", "diversity", "testimonial"] },
  { key: "community", items: ["endorsements", "nominations", "followers", "givenEndorsements", "givenNominations", "visits", "freshness"] },
  { key: "awards", items: ["builderOfTheWeek", "buildOfTheWeek"] },
];

/** La fórmula sin puntos de nadie, con los mismos links. Para Explorar y para cuando no hay desglose. */
export function scoreFormula(): { key: ScoreCategoryKey; items: { key: ScoreItemKey; href: string }[] }[] {
  // Los links van al editor aunque quien mira no sea el dueño: acá se habla de cómo sumar uno.
  return FORMULA.map(({ key, items }) => ({
    key,
    items: items.map((item) => ({ key: item, href: itemHref(item, true) })),
  }));
}

/** Los valores que interpolan las reglas de cada ítem en messages (shared.scoreInfo.rules). */
export const SCORE_RULE_VALUES = { award: AWARD_POINTS_PER_WIN } as const;
