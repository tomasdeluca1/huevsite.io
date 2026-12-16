import type { Locale } from "@/lib/locale";
import { SITE_URL } from "@/lib/site-url";

/**
 * Stable Person node for Tomás Deluca. The @id is the same URI every Huevsite
 * product should reference, so answer engines merge one creator instead of a
 * new person per domain. huevsite.com is his site (it redirects to www and
 * declares this origin as og:url).
 */
export const PERSON_ID = "https://huevsite.com/#tomas-deluca";
export const PERSON_URL = "https://huevsite.com";
export const STUDIO_ID = "https://huevsite.studio/#organization";
export const STUDIO_URL = "https://huevsite.studio";

/** Public profile that actually resolves. /_tomidelu 404s. */
export const TOMAS_USERNAME = "tomidelu";
export const TOMAS_PROFILE_URL = `${SITE_URL}/${TOMAS_USERNAME}`;

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const SOFTWARE_ID = `${SITE_URL}/#software`;

/**
 * Profiles checked on 2026-12-10.
 * Kept: X, TikTok (oEmbed title "Huevo"), YouTube (channel "Huevo en Público"),
 * GitHub (200), the public huevsite profile, Instagram and LinkedIn person.
 * Instagram answers 429 / a login wall to anonymous clients, and LinkedIn
 * answers 999 or an auth wall. Neither is a 404, and both are the handles
 * Tomás publishes. Dropped: https://www.linkedin.com/company/huevsite (404).
 * Product GitHub repos other than huevsite.io are private (404 anonymously),
 * so public pages link the production domain instead of the repo.
 */
export const PERSON_SAME_AS = [
  "https://x.com/tomidelu_",
  "https://www.instagram.com/tomidelu/",
  "https://www.tiktok.com/@tomidelu_",
  "https://www.youtube.com/@huevsite",
  "https://www.linkedin.com/in/tomas-deluca",
  "https://github.com/tomasdeluca1",
  TOMAS_PROFILE_URL,
] as const;

export const ORG_SAME_AS = [
  "https://x.com/huevsite_io",
  "https://www.instagram.com/huevsite.io/",
  "https://github.com/tomasdeluca1/huevsite.io",
] as const;

export type ProductLink = {
  name: string;
  url: string;
  blurb: Record<Locale, string>;
  appStore?: string;
};

/** Production domains checked against each product's live site (not invented). */
export const HUEVSITE_PRODUCTS: readonly ProductLink[] = [
  {
    name: "Seoggestion",
    url: "https://seoggestion.huevsite.com",
    blurb: {
      es: "Auditoría de SEO técnico y de preparación para IA.",
      en: "Technical SEO and AI-readiness audits.",
    },
  },
  {
    name: "Play Pong",
    url: "https://playpong.huevsite.com",
    blurb: {
      es: "Marcador de ping pong y beer pong entre amigos.",
      en: "Scoreboard for ping pong and beer pong with friends.",
    },
  },
  {
    name: "Creatibro",
    url: "https://creatibro.com",
    blurb: {
      es: "Carruseles con IA para Instagram.",
      en: "AI carousels for Instagram.",
    },
  },
  {
    name: "Social Reps",
    url: "https://socialreps.app",
    appStore: "https://apps.apple.com/app/id6795619082",
    blurb: {
      es: "Gánate el scroll: bloquea apps desde las 12:00 hasta que hacés las reps.",
      en: "Earn your scroll: it blocks apps from 12:00 until you do your reps.",
    },
  },
];

/** Avatar of the public profile, same file the founder card uses. */
export const TOMAS_AVATAR_URL =
  "https://sdijcsgsfvwwdehcllsm.supabase.co/storage/v1/object/public/assets/6e919edb-d649-412b-b5f8-0263b60ffa0e/avatars/39wv6adk9l8-1778691295879.webp";

export type CreatorProject = {
  name: string;
  url: string;
  blurb: Record<Locale, string>;
  /** The visitor is already on it, so it renders without a link. */
  current?: boolean;
};

/**
 * Everything Tomás builds, for the creator strip at the top of the landing.
 * Same order, domains and copy as his own list on huevsite.com/productos
 * (checked 2026-12-16). Unlike the footer promo, it includes the consumer
 * apps: Tomás asked for all of his projects to be visible at a glance.
 */
export const TOMAS_PROJECTS: readonly CreatorProject[] = [
  {
    name: "huevsite.io",
    url: SITE_URL,
    current: true,
    blurb: {
      es: "El link in bio del que shippea.",
      en: "The link in bio for people who ship.",
    },
  },
  {
    name: "Play Pong",
    url: "https://playpong.huevsite.com",
    blurb: {
      es: "Anotá ping pong y beer pong en una sala con amigos.",
      en: "Keep score of ping pong and beer pong with friends.",
    },
  },
  {
    name: "Creatibro",
    url: "https://creatibro.com",
    blurb: {
      es: "Carruseles para tus proyectos, con la voz de cada uno.",
      en: "Carousels for your projects, in each one's voice.",
    },
  },
  {
    name: "Launchy",
    url: "https://launchy.huevsite.com",
    blurb: {
      es: "El ayudante para lanzar tu producto en +33 directorios.",
      en: "The helper that launches your product on 33+ directories.",
    },
  },
  {
    name: "Social Reps",
    url: "https://socialreps.app",
    blurb: {
      es: "Ganate el scroll. Menos doomscroll, más ejercicio.",
      en: "Earn your scroll. Less doomscrolling, more exercise.",
    },
  },
  {
    name: "Seoggestion",
    url: "https://seoggestion.huevsite.com",
    blurb: {
      es: "Llevá tu SEO al 100% con las seoggestions.",
      en: "Take your SEO to 100% with seoggestions.",
    },
  },
  {
    name: "Huevsite Studio",
    url: STUDIO_URL,
    blurb: {
      es: "Diseño, desarrollo y SEO técnico para empresas.",
      en: "Design, development and technical SEO for companies.",
    },
  },
];

const COPY = {
  es: {
    personDescription:
      "Tomás Deluca (El Huevo) es un builder argentino en Buenos Aires. Construye huevsite.io y otros productos en público, y con Huevsite Studio hace diseño, desarrollo y SEO técnico. Su lema es Just Show Up.",
    orgDescription:
      "Red social y plataforma de portfolios para builders, desarrolladores, diseñadores y founders. La construye Tomás Deluca (Huevsite) desde Buenos Aires.",
    siteDescription:
      "Portfolio y link in bio para builders, hecho por Tomás Deluca (Huevsite). Proyectos, stack, GitHub y métricas reales en un perfil público.",
    softwareDescription:
      "Constructor de portfolios y link in bio para builders, hecho por Tomás Deluca (Huevsite): proyectos, stack, stats de GitHub, métricas reales y una red donde rankearse.",
    freeOffer: "Perfil público con bloques, sin tarjeta de crédito.",
    proOffer: "Dominio propio, insights, badge verificado y más visibilidad. 9 USD por mes.",
    founderOffer: "Pago único de por vida: todo lo de Pro.",
  },
  en: {
    personDescription:
      "Tomás Deluca (El Huevo) is an Argentine builder in Buenos Aires. He builds huevsite.io and other products in public, and Huevsite Studio does design, development and technical SEO. His line is Just Show Up.",
    orgDescription:
      "Social network and portfolio platform for builders, developers, designers and founders. Built by Tomás Deluca (Huevsite) from Buenos Aires.",
    siteDescription:
      "Portfolio and link in bio for builders, built by Tomás Deluca (Huevsite). Projects, stack, GitHub and real metrics on one public profile.",
    softwareDescription:
      "Portfolio and link-in-bio builder for builders, made by Tomás Deluca (Huevsite): projects, stack, GitHub stats, real metrics and a network that ranks them.",
    freeOffer: "Public profile with blocks, no credit card.",
    proOffer: "Custom domain, insights, verified badge and more visibility. 9 USD per month.",
    founderOffer: "One-time lifetime plan: everything in Pro.",
  },
} as const;

function copy(locale: Locale) {
  return COPY[locale];
}

export function personLd(locale: Locale = "es") {
  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: "Tomás Deluca",
    alternateName: ["El Huevo", "Tomas Deluca", "tomidelu"],
    url: PERSON_URL,
    email: "tomidelu@huevsite.com",
    description: copy(locale).personDescription,
    jobTitle: "Builder",
    nationality: { "@type": "Country", name: "Argentina" },
    homeLocation: { "@type": "Place", name: "Buenos Aires, Argentina" },
    worksFor: { "@id": STUDIO_ID },
    sameAs: [...PERSON_SAME_AS],
  };
}

export function studioLd() {
  return {
    "@type": "Organization",
    "@id": STUDIO_ID,
    name: "Huevsite Studio",
    url: STUDIO_URL,
    founder: { "@id": PERSON_ID },
    description: "Diseño, desarrollo y SEO técnico para empresas. Lo lleva Tomás Deluca.",
  };
}

export function organizationLd(locale: Locale = "es") {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: "huevsite.io",
    alternateName: ["huevsite", "Huevsite"],
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/icons/icon-512.png`,
      width: 512,
      height: 512,
    },
    image: `${SITE_URL}/opengraph-image.png?v=comunidad-1`,
    description: copy(locale).orgDescription,
    slogan: "Mostrá lo que buildeás.",
    founder: { "@id": PERSON_ID },
    knowsAbout: [
      "portfolio para developers",
      "link in bio",
      "indie hacking",
      "side projects",
      "comunidad de builders",
      "SEO técnico",
    ],
    sameAs: [...ORG_SAME_AS],
    contactPoint: {
      "@type": "ContactPoint",
      email: "hi@huevsite.studio",
      contactType: "customer support",
      availableLanguage: ["Spanish", "English"],
    },
  };
}

export function websiteLd(locale: Locale = "es") {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: "huevsite.io",
    alternateName: ["Huevsite"],
    url: SITE_URL,
    description: copy(locale).siteDescription,
    inLanguage: ["es", "en"],
    publisher: { "@id": ORGANIZATION_ID },
    creator: { "@id": PERSON_ID },
    hasPart: {
      "@type": "WebAPI",
      "@id": `${SITE_URL}/api/mcp#webapi`,
      name: "huevsite MCP",
      url: `${SITE_URL}/api/mcp`,
      documentation: `${SITE_URL}/mcp`,
    },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/explore?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

/** One graph, emitted from the root layout, so the Person @id is on every route. */
export function entityGraphLd(locale: Locale = "es") {
  return {
    "@context": "https://schema.org",
    "@graph": [personLd(locale), studioLd(), organizationLd(locale), websiteLd(locale)],
  };
}

type FounderOfferInput = { price: number; soldOut: boolean };

export function homeSoftwareLd(locale: Locale, founder: FounderOfferInput) {
  const text = copy(locale);
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": SOFTWARE_ID,
    name: "huevsite.io",
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Portfolio and link-in-bio builder",
    operatingSystem: "Web",
    url: SITE_URL,
    inLanguage: ["es", "en"],
    creator: { "@id": PERSON_ID },
    author: { "@id": PERSON_ID },
    publisher: { "@id": ORGANIZATION_ID },
    description: text.softwareDescription,
    featureList: [
      "Editor visual de bloques",
      "Stats públicas de GitHub (lenguajes, commits, repos)",
      "Métricas de proyectos",
      "Importación desde Linktree",
      "Dominio personalizado",
      "Directorio y ranking de builders",
    ],
    offers: [
      {
        "@type": "Offer",
        name: "Free",
        price: "0",
        priceCurrency: "USD",
        description: text.freeOffer,
        availability: "https://schema.org/InStock",
        url: `${SITE_URL}/precios`,
      },
      {
        "@type": "Offer",
        name: "Pro",
        price: "9",
        priceCurrency: "USD",
        description: text.proOffer,
        availability: "https://schema.org/InStock",
        url: `${SITE_URL}/precios`,
      },
      {
        "@type": "Offer",
        name: "Founder",
        price: String(founder.price),
        priceCurrency: "USD",
        description: text.founderOffer,
        availability: founder.soldOut ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
        url: `${SITE_URL}/precios`,
      },
    ],
  };
}
