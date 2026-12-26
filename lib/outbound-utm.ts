import { safeHref } from "@/lib/safe-url";

/**
 * Única fuente de UTM para los links que salen de huevsite.io. Los helpers de
 * promo (lib/cross-promo.ts), sponsors (lib/sponsors.ts, lib/sponsor.ts) y los
 * productos de los builders pasan todos por `withOutboundUtm`.
 */
export const OUTBOUND_UTM_SOURCE = "huevsite.io";

export type OutboundUtm = {
  medium: string;
  campaign: string;
  content?: string;
  source?: string;
};

type Options = {
  /** Lo que devuelve un valor que no es un link navegable (mismo default que safeHref). */
  fallback?: string;
  /** Pisa los utm_* que ya vienen en la URL. Sin esto, los del destino mandan. */
  force?: boolean;
};

const OWN_HOSTS = new Set(["huevsite.io", "www.huevsite.io"]);

/**
 * Agrega el set UTM a un link saliente. Solo toca URLs http(s) absolutas de
 * otro sitio: los paths internos, anchors, mailto:, tel: y las URLs sin
 * protocolo vuelven tal cual, y lo que ejecuta código cae al fallback.
 *
 * Los parámetros se suman al final de la query en vez de reserializarla, así
 * los que ya estaban (y el hash) quedan byte a byte como los escribió el dueño.
 */
export function withOutboundUtm(value: unknown, utm: OutboundUtm, { fallback = "#", force = false }: Options = {}): string {
  const href = safeHref(value, fallback);
  if (!/^https?:\/\//i.test(href)) return href;

  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  // Un link a nuestro propio sitio con utm_source=huevsite.io se atribuiría a sí mismo.
  if (OWN_HOSTS.has(url.hostname)) return href;

  const params: [string, string | undefined][] = [
    ["utm_source", utm.source ?? OUTBOUND_UTM_SOURCE],
    ["utm_medium", utm.medium],
    ["utm_campaign", utm.campaign],
    ["utm_content", utm.content],
  ];
  const added: string[] = [];
  for (const [key, param] of params) {
    if (!param) continue;
    if (!url.searchParams.has(key)) added.push(`${key}=${encodeURIComponent(param)}`);
    else if (force) url.searchParams.set(key, param);
  }
  if (added.length > 0) url.search = [url.search.slice(1), ...added].filter(Boolean).join("&");
  return url.toString();
}

/** El producto destacado arriba de Builders Hunt. */
export function buildOfTheWeekHref(url: unknown): string {
  return withOutboundUtm(url, { medium: "referral", campaign: "build_of_the_week", content: "feed_featured" });
}

/** El producto de un lanzamiento en Builders Hunt. */
export function buildersHuntHref(url: unknown): string {
  return withOutboundUtm(url, { medium: "referral", campaign: "builders_hunt", content: "feed_launch_card" });
}

export type ProfileProjectContent = "project_card" | "project_media" | "links_button";

/** Un proyecto en el perfil público (o sub-site) de un builder. */
export function profileProjectHref(url: unknown, content: ProfileProjectContent, fallback?: string): string {
  return withOutboundUtm(url, { medium: "referral", campaign: "profile_project", content }, { fallback });
}

export type ProfileLinkContent = "website" | "custom" | "media" | "certification" | "writing" | "community" | "links_button";

/** El resto de los links propios que un builder pone en su perfil. */
export function profileLinkHref(url: unknown, content: ProfileLinkContent, fallback?: string): string {
  return withOutboundUtm(url, { medium: "referral", campaign: "profile_link", content }, { fallback });
}

export type WeeklySponsorPlacement = "feed_weekly_sponsor" | "dashboard_weekly_sponsor" | "newsletter_weekly_sponsor";

/** UTM del sponsor de la semana. La validación de la URL vive en lib/sponsor.ts. */
export function weeklySponsorUtm(placement: WeeklySponsorPlacement): OutboundUtm {
  return { medium: "sponsor", campaign: "weekly_sponsor", content: placement };
}
