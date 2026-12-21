import type { Locale } from "@/lib/locale";

/**
 * Sponsored slots: reusable, data-driven promo spaces on huevsite.io.
 * They start with Seoggestion, but any external brand can be added as a
 * Sponsor here and assigned to a placement, without touching the component.
 */

export const SPONSOR_UTM_SOURCE = "huevsite.io";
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

export const SPONSORS = {
  seoggestion: {
    id: "seoggestion",
    name: "Seoggestion",
    url: "https://seoggestion.huevsite.com/",
    utmCampaign: "seoggestion",
    copy: {
      es: {
        brand: "Seoggestion",
        title: "Tu sitio ya está online. Hacé que Google lo encuentre.",
        body: "Poné tu dominio y en segundos sabés qué está frenando tu posicionamiento y qué conviene arreglar primero, explicado en criollo.",
        cta: "Analizar mi sitio gratis",
        note: "Gratis, sin instalar nada",
      },
      en: {
        brand: "Seoggestion",
        title: "Your site is live. Make sure Google finds it.",
        body: "Enter your domain and in seconds see what holds back your ranking and what to fix first, in plain English.",
        cta: "Analyze my site for free",
        note: "Free, nothing to install",
      },
    },
  },
} as const satisfies Record<string, Sponsor>;

export type SponsorId = keyof typeof SPONSORS;

/** Which sponsor fills each placement. Swap a value to sell the slot. */
export const SPONSOR_BY_PLACEMENT: Record<SponsorPlacement, SponsorId> = {
  landing_mid: "seoggestion",
  explore_feed: "seoggestion",
  blog_index: "seoggestion",
  blog_article: "seoggestion",
  dashboard_footer: "seoggestion",
};

export function isSponsorPlacement(value: string): value is SponsorPlacement {
  return (SPONSOR_PLACEMENTS as readonly string[]).includes(value);
}

export function sponsorForPlacement(placement: SponsorPlacement): Sponsor {
  return SPONSORS[SPONSOR_BY_PLACEMENT[placement]];
}

/**
 * Sponsor URL with the sponsor UTM set and the placement as utm_content:
 * ?utm_source=huevsite.io&utm_medium=sponsor&utm_campaign=<campaign>&utm_content=<placement>
 */
export function sponsorHref(sponsor: Sponsor, placement: SponsorPlacement): string {
  const url = new URL(sponsor.url);
  url.searchParams.set("utm_source", SPONSOR_UTM_SOURCE);
  url.searchParams.set("utm_medium", SPONSOR_UTM_MEDIUM);
  url.searchParams.set("utm_campaign", sponsor.utmCampaign);
  url.searchParams.set("utm_content", placement);
  return url.toString();
}

export function sponsoredHrefForPlacement(placement: SponsorPlacement): string {
  return sponsorHref(sponsorForPlacement(placement), placement);
}
