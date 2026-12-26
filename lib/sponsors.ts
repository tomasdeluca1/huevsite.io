import type { Locale } from "@/lib/locale";
import { OUTBOUND_UTM_SOURCE, withOutboundUtm } from "@/lib/outbound-utm";

/**
 * Sponsored slots: reusable, data-driven promo spaces on huevsite.io.
 * Any brand can be added as a Sponsor here and assigned to a placement,
 * without touching the component. A placement with no sponsor renders nothing.
 */

export const SPONSOR_UTM_SOURCE = OUTBOUND_UTM_SOURCE;
export const SPONSOR_UTM_MEDIUM = "sponsor";

export const SPONSOR_PLACEMENTS = [
  "landing_mid",
  "explore_feed",
  "blog_index",
  "blog_article",
  "dashboard_footer",
] as const;

export type SponsorPlacement = (typeof SPONSOR_PLACEMENTS)[number];

export type SponsoredVariant = "banner" | "inline" | "compact";

export type SponsorCopy = {
  /** Short brand line shown above the headline (the sponsor's name). */
  brand: string;
  title: string;
  body: string;
  cta: string;
  /** Friction-free micro signal under the CTA, e.g. "Gratis, en segundos". */
  note: string;
};

export type Sponsor = {
  id: string;
  name: string;
  /** Landing URL without UTM params. */
  url: string;
  utmCampaign: string;
  copy: Record<Locale, SponsorCopy>;
};

/** Sponsors with a running campaign, by id. Empty while no slot is sold. */
export const SPONSORS: Readonly<Record<string, Sponsor>> = {};

/** Which sponsor id fills each placement. Leave a placement out to keep it empty. */
export const SPONSOR_BY_PLACEMENT: Readonly<Partial<Record<SponsorPlacement, string>>> = {};

export function isSponsorPlacement(value: string): value is SponsorPlacement {
  return (SPONSOR_PLACEMENTS as readonly string[]).includes(value);
}

/** Active sponsor of a placement, or null when the slot is not sold. */
export function sponsorForPlacement(placement: SponsorPlacement): Sponsor | null {
  const id = SPONSOR_BY_PLACEMENT[placement];
  return (id && SPONSORS[id]) || null;
}

/**
 * Sponsor URL with the sponsor UTM set and the placement as utm_content:
 * ?utm_source=huevsite.io&utm_medium=sponsor&utm_campaign=<campaign>&utm_content=<placement>
 */
export function sponsorHref(sponsor: Sponsor, placement: SponsorPlacement): string {
  return withOutboundUtm(
    sponsor.url,
    { medium: SPONSOR_UTM_MEDIUM, campaign: sponsor.utmCampaign, content: placement },
    { force: true },
  );
}

export function sponsoredHrefForPlacement(placement: SponsorPlacement): string | null {
  const sponsor = sponsorForPlacement(placement);
  return sponsor && sponsorHref(sponsor, placement);
}
