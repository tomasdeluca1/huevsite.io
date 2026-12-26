import type { Locale } from "@/lib/locale";
import { OUTBOUND_UTM_SOURCE, withOutboundUtm } from "@/lib/outbound-utm";

/** UTM set every outbound link to a product of Tomás carries. */
export const REFERRAL_UTM_SOURCE = OUTBOUND_UTM_SOURCE;
export const REFERRAL_UTM_MEDIUM = "referral";
export const REFERRAL_UTM_CAMPAIGN = "crosspromo";

export const PLACEMENTS = [
  "attribution",
  "footer",
  "founder_nav",
  "founder_bio",
  "project_url",
  "creator_strip",
  "seoggestion_ad",
] as const;

export type CrossPromoPlacement = (typeof PLACEMENTS)[number];

/**
 * Canonical targets for the builders cluster plus the hub.
 * Consumer products (Play Pong, Social Reps) stay off this site's promo.
 */
export const TARGETS = {
  huevsite: "https://huevsite.com",
  productos: "https://huevsite.com/productos",
  seoggestion: "https://seoggestion.huevsite.com",
  creatibro: "https://creatibro.com",
} as const;

export type CrossPromoTarget = keyof typeof TARGETS;

export type SiblingPromo = {
  target: "seoggestion" | "creatibro";
  name: string;
  blurb: Record<Locale, string>;
};

/** The two siblings huevsite.io recommends. Order is the footer order. */
export const BUILDER_SIBLINGS: readonly SiblingPromo[] = [
  {
    target: "seoggestion",
    name: "Seoggestion",
    blurb: {
      es: "A veces armás algo lindo y Google mira para otro lado.",
      en: "You can build something lovely and Google still looks away.",
    },
  },
  {
    target: "creatibro",
    name: "Creatibro",
    blurb: {
      es: "El proyecto ya está. El texto para contarlo, no.",
      en: "The project is done. The words to show it off aren't.",
    },
  },
];

/**
 * Adds the referral UTM set to any URL, without duplicating utm_* params
 * that are already there and keeping every other query param untouched.
 * Forced: these are our own products, so a stale utm set gets replaced.
 */
export function referralHref(href: string): string {
  return withOutboundUtm(href, { medium: REFERRAL_UTM_MEDIUM, campaign: REFERRAL_UTM_CAMPAIGN }, { force: true });
}

export function crossPromoHref(target: CrossPromoTarget): string {
  return referralHref(TARGETS[target]);
}

/** Same UTM set as crossPromoHref, for a family URL outside TARGETS. */
export function familyHref(href: string): string {
  return referralHref(href);
}

/**
 * The Seoggestion native ad on the landing. medium=ad on purpose: it's a
 * paid-style placement, measured apart from the organic family links above.
 */
export const SEOGGESTION_AD_HREF =
  "https://seoggestion.huevsite.com/?utm_source=huevsite.io&utm_medium=ad&utm_campaign=seoggestion_crosspromo";
