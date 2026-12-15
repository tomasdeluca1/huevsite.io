import { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { getShowcaseData, getActiveBuildersThisWeek, getNetworkPulse, getAllWinners, getPublishedProjectCount } from "@/lib/showcase-service";
import LandingPageClient from "@/components/landing/LandingPageClient";
import { SITE_URL } from "@/lib/site-url";
import { getFeaturedTestimonials } from "@/lib/testimonial-service";
import { getYearlyCheckoutConfig } from "@/lib/lemon-yearly-checkout";
import { getPublishedFaqs } from "@/lib/faq-service";
import { getSiteSettings } from "@/lib/site-settings-service";
import { safeJsonLd } from "@/lib/json-ld";
import { canonical, keywordsFor } from "@/lib/seo";
import { getLocale } from "@/lib/locale";
import { homeSoftwareLd } from "@/lib/creator";
import { faqPageLd, mergeFaqs } from "@/lib/aeo-faq";
import { getCommunityWall } from "@/lib/community-wall";
import { resolveFounderOffer } from "@/lib/founder-offer";
import { attributionFromSearchParams } from "@/lib/checkout-attribution";
import { BING_SITE_AUTH_CODE } from "@/lib/bing-site-auth";
import { getPricingUser } from "@/lib/pricing-user";

export const dynamic = "force-dynamic";

// The home OG image (app/opengraph-image.tsx) is the community wall: the most
// active builders of the last 30 days. Next stamps the image route with a
// 1-year immutable Cache-Control, and X/LinkedIn cache by URL, so the og:image
// URL carries the ISO week: the wall refreshes every Monday and stays stable
// within the week. Bump OG_DESIGN when the design changes.
const OG_DESIGN = "comunidad";

function isoWeek(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-w${String(week).padStart(2, "0")}`;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing");
  const locale = await getLocale();
  const OG_TITLE = t("metaTitle");
  const OG_DESCRIPTION = t("metaDescription");
  const v = `${OG_DESIGN}-${isoWeek()}`;
  return {
    title: OG_TITLE,
    description: OG_DESCRIPTION,
    keywords: keywordsFor("home", locale),
    alternates: { canonical: canonical("/") },
    other: {
      "mcp-docs": `${SITE_URL}/mcp`,
      "mcp-server": `${SITE_URL}/api/mcp`,
      // Bing Webmaster Tools. Home only, next to the static /BingSiteAuth.xml.
      "msvalidate.01": BING_SITE_AUTH_CODE,
    },
    openGraph: {
      title: OG_TITLE,
      description: OG_DESCRIPTION,
      url: SITE_URL,
      type: "website",
      siteName: "huevsite.io",
      locale: locale === "en" ? "en_US" : "es_AR",
      alternateLocale: locale === "en" ? ["es_AR"] : ["en_US"],
      images: [
        { url: `${SITE_URL}/opengraph-image?v=${v}`, width: 1200, height: 630, alt: OG_TITLE },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: OG_TITLE,
      description: OG_DESCRIPTION,
      site: "@huevsite_io",
      creator: "@huevsite_io",
      images: [`${SITE_URL}/twitter-image?v=${v}`],
    },
  };
}

const speakableSchema = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "huevsite.io | Mostrá lo que buildeás",
  url: "https://huevsite.io",
  speakable: {
    "@type": "SpeakableSpecification",
    cssSelector: ["h1", "h2", "[data-speakable]"],
  },
};

export default async function LandingPage({
  searchParams,
}: {
  searchParams?: { [key: string]: string | string[] | undefined };
}) {
  // A/B T1 (hero H1): sticky 50/50 assignment. Returning visitors keep their
  // cookie'd variant (no flash — the H1 is decided server-side); first visits
  // get a random one that the client then persists (cookie + localStorage).
  // The page is already force-dynamic, so reading cookies() costs nothing new.
  const abCookie = cookies().get("hv_hero_variant")?.value;
  const heroAbVariant: "identity" | "outcome" =
    abCookie === "identity" || abCookie === "outcome"
      ? abCookie
      : Math.random() < 0.5
      ? "identity"
      : "outcome";

  const [data, testimonials, faqs, settings, activeThisWeek, networkPulse, communityWall, winners, projectCount, pricingUser] = await Promise.all([
    getShowcaseData(),
    getFeaturedTestimonials(),
    getPublishedFaqs(),
    getSiteSettings(),
    getActiveBuildersThisWeek(),
    getNetworkPulse(),
    getCommunityWall(),
    getAllWinners().catch(() => []),
    getPublishedProjectCount(),
    getPricingUser(),
  ]);

  // FAQPage: the answer-first set (keyword tree) plus any admin FAQ that
  // isn't a duplicate question. The Person / Organization / WebSite graph
  // lives in the root layout so the same @id is on every route.
  const locale = await getLocale();
  const founderOffer = resolveFounderOffer();
  const faqItems = mergeFaqs(
    locale,
    faqs.map((faq) => ({ question: faq.question, answer: faq.answer })),
  );
  const jsonLd = [
    homeSoftwareLd(locale, { price: founderOffer.price, soldOut: !founderOffer.available }),
    faqPageLd(faqItems),
    speakableSchema,
  ];

  return (
    <>
      {/* React hoists these into the layout's <head>; wrapping them in a
          <head> nests a second one inside <body> and breaks hydration. */}
      <link rel="help" href={`${SITE_URL}/mcp`} title="Documentación del MCP de huevsite" />
      <link rel="describedby" href={`${SITE_URL}/llms.txt`} type="text/plain" title="llms.txt" />
      <link rel="service" href={`${SITE_URL}/.well-known/ai-catalog.json`} type="application/ai-catalog+json" title="Catálogo de servidores MCP" />
      {/* Plain <script>, NOT next/script: with strategy="beforeInteractive"
          next/script only ships the tag inside the RSC flight payload and
          injects it client-side, so the JSON-LD was absent from the server
          HTML entirely — invisible to every crawler that doesn't run JS
          (Bing, LinkedIn, and the AI bots robots.txt explicitly invites). */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <LandingPageClient
        spotlightBuilders={(data.randoms?.length ? data.randoms : data.winners.map(({ user }) => user))
          .filter(Boolean)
          .map(({ username, name, image, tagline, builder_score, blocks }) => ({
            username,
            name,
            image,
            tagline,
            builder_score,
            blocks: (blocks ?? []).flatMap(({ type, visible, data: blockData }: { type: string; visible: boolean; data?: Record<string, unknown> }) => {
              if (visible === false) return [];
              switch (type) {
                case "building":
                  return [{ type, project: blockData?.project, title: blockData?.title, stack: blockData?.stack }];
                case "project":
                  return [{ type, title: blockData?.title, stack: blockData?.stack }];
                case "stack":
                  return [{ type, items: blockData?.items }];
                default:
                  return [];
              }
            }),
          }))}
        testimonials={testimonials}
        faqs={faqs}
        founderVideoUrl={settings.founder_video_url || ""}
        founderQuote={settings.founder_quote || ""}
        activeThisWeek={activeThisWeek}
        networkPulse={networkPulse}
        heroAbVariant={heroAbVariant}
        founderOffer={founderOffer}
        yearlyAvailable={Boolean(getYearlyCheckoutConfig())}
        pricingUser={pricingUser}
        attribution={attributionFromSearchParams(searchParams)}
        communityWall={communityWall}
        winners={winners}
        projectCount={projectCount}
      />
    </>
  );
}
