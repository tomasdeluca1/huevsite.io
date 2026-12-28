import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import FeedPageClient from "./FeedPageClient";
import { getLatestBuildWinner } from "@/lib/build-winner-service";
import { fetchLaunchOg, truncate } from "@/lib/og/shared";
import { parseLaunchShareParams } from "@/lib/launch-share";
import { getLocale } from "@/lib/locale";
import { keywordsFor, pageMetadata } from "@/lib/seo";
import { SITE_URL } from "@/lib/site-url";
import { isEnabled } from "@/lib/feature-flags";

// El último Build of the Week se lee en cada visita.
export const dynamic = "force-dynamic";

// Shared-launch deep links (/feed?launch=<id>) get their own OG: the launched
// product's info with an upvote CTA, rendered by /api/og/launch/[id].
export async function generateMetadata({
  searchParams,
}: {
  searchParams: { launch?: string; week?: string };
}): Promise<Metadata> {
  const t = await getTranslations("feed");
  const locale = await getLocale();
  const base = pageMetadata({
    path: "/feed",
    title: t("metaTitle"),
    description: t("metaDescription"),
    locale,
    keywords: keywordsFor("feed", locale),
  });

  // Lenient parse: shared links arrive with the `&` percent-encoded often
  // enough (launch=<uuid>%26week=...) that we extract the UUID instead of
  // trusting the param split — otherwise crawlers get the generic OG.
  const { launchId } = parseLaunchShareParams(searchParams.launch, searchParams.week);
  if (!launchId) return base;
  const og = await fetchLaunchOg(launchId);
  if (!og) return base;

  const pitch = og.description ? truncate(og.description, 120) : t("launchMetaFallback", { username: og.username });
  return pageMetadata({
    // Canonical clean deep link: tells crawlers that mangled variants resolve here.
    path: `/feed?launch=${launchId}`,
    title: t("launchMetaTitle", { title: og.title }),
    description: t("launchMetaDescription", { description: /[.!?…]$/.test(pitch) ? pitch : `${pitch}.` }),
    locale,
    keywords: keywordsFor("feed", locale),
    // ?v=<upvotes> busts social caches as the count moves, so shares stay fresh.
    image: `${SITE_URL}/api/og/launch/${launchId}?v=${og.upvotes}`,
  });
}

export default async function FeedPage() {
  return <FeedPageClient showBuildOfTheWeek={isEnabled("buildOfTheWeek")} buildWinner={await getLatestBuildWinner()} />;
}
