import { isReservedUsername } from "@/lib/reserved-usernames";

// Convierte un path real en su patrón de ruta, sin query ni ids ni usernames:
// /api/public/profile/ana?x=1 -> /api/public/profile/[username].
// routes.test.ts compara estas listas con app/: una ruta nueva que falte acá lo rompe.

/** Rutas de API con segmentos dinámicos. */
const DYNAMIC_API_ROUTES = [
  "/api/admin/builder-interview/[id]",
  "/api/admin/builder-interview/[id]/approve",
  "/api/admin/builder-interview/[id]/regenerate",
  "/api/admin/builder-interview/[id]/video",
  "/api/admin/builder-interview/[id]/video/playback-url",
  "/api/admin/builder-interview/[id]/video/toggle-public",
  "/api/admin/faqs/[id]",
  "/api/admin/testimonials/[id]",
  "/api/admin/testimonials/[id]/face",
  "/api/badge/bdls/[username]",
  "/api/badge/launch/[blockId]",
  "/api/blocks/[id]",
  "/api/builder-interview/[token]",
  "/api/builder-interview/[token]/review",
  "/api/builder-interview/[token]/video",
  "/api/builder-interview/[token]/video/complete",
  "/api/builder-interview/[token]/video/playback-url",
  "/api/builder-interview/[token]/video/upload-url",
  "/api/builder-interview/public-video/[interviewId]",
  "/api/launches/[id]/upvote",
  "/api/mcp/tokens/[id]",
  "/api/og/[username]",
  "/api/og/[username]/[slug]",
  "/api/og/avance/[blockId]",
  "/api/og/launch/[id]",
  "/api/public/profile/[username]",
  "/api/sub-sites/[id]",
  "/api/sub-sites/[id]/blocks",
];

/** Rutas estáticas que un patrón de arriba se llevaría puestas. */
const STATIC_API_ROUTES = [
  "/api/admin/builder-interview/invite",
  "/api/admin/builder-interview/list",
  "/api/admin/builder-interview/search",
  "/api/blocks/reorder",
];

const API_ROUTES = [...STATIC_API_ROUTES, ...DYNAMIC_API_ROUTES].map((route) => route.split("/"));

/** Primeros segmentos de app/ que no están en la lista de usernames reservados. */
const PAGE_SEGMENTS = new Set([
  "builder-de-la-semana", "builder-of-the-week", "builders", "mcp", "taste-master", "r",
]);

const isParam = (segment: string) => segment.startsWith("[");
const looksLikeId = (segment: string) =>
  /^\d+$/.test(segment) || /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(segment) || /^(?=.*\d)(\w{16,}|(?=.*[A-Z])[\w-]{16,})$/.test(segment) || /@|%40/i.test(segment);

function matchApiRoute(segments: string[]): string | null {
  let best: string[] | null = null;
  for (const route of API_ROUTES) {
    if (route.length !== segments.length) continue;
    if (!route.every((part, i) => isParam(part) || part === segments[i])) continue;
    if (!best || route.filter(isParam).length < best.filter(isParam).length) best = route;
  }
  return best && best.join("/");
}

/** Path de una URL absoluta o relativa, sin query ni hash. */
function pathOf(input: string): string {
  const path = input.trim().replace(/^[a-z][a-z\d+.-]*:\/\/[^/?#]*/i, "").replace(/[?#].*$/, "");
  return `/${path}`.replace(/\/{2,}/g, "/").replace(/(.)\/$/, "$1");
}

export function normalizeRoute(input: string): string {
  const path = pathOf(input);
  if (path === "/" || path.includes("[")) return path;
  const segments = path.split("/");
  const generic = () => segments.map((segment) => (looksLikeId(segment) ? "[id]" : segment)).join("/");

  if (segments[1] === "api") return matchApiRoute(segments) ?? generic();
  if (segments[1] === "taste" && segments.length === 3) return "/taste/[username]";
  if (segments[1].startsWith("_") || (segments.length === 2 && segments[1].includes("."))) return path;
  if (PAGE_SEGMENTS.has(segments[1]) || isReservedUsername(segments[1])) return generic();
  // Lo demás es app/[username]: el username no sale de acá.
  return ["", "[username]", ...segments.slice(2).map(() => "[slug]")].join("/");
}
