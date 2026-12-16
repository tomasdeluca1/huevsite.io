import type { Locale } from "@/lib/locale";

/** Slug of this product. Every cross link uses it as utm_source. */
export const PRODUCT_SLUG = "huevsiteio";

export const CROSS_PROMO_MEDIUM = "cross_promo";
export const CROSS_PROMO_CAMPAIGN = "huevsite_family";

export const PLACEMENTS = [
  "attribution",
  "footer",
  "founder_nav",
  "founder_bio",
  "project_url",
  "creator_strip",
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

export function crossPromoHref(target: CrossPromoTarget, placement: CrossPromoPlacement): string {
  return familyHref(TARGETS[target], placement);
}

/** Same UTM set as crossPromoHref, for a family URL outside TARGETS. */
export function familyHref(href: string, placement: CrossPromoPlacement): string {
  const url = new URL(href);
  url.searchParams.set("utm_source", PRODUCT_SLUG);
  url.searchParams.set("utm_medium", CROSS_PROMO_MEDIUM);
  url.searchParams.set("utm_campaign", CROSS_PROMO_CAMPAIGN);
  url.searchParams.set("utm_content", placement);
  return url.toString();
}
