import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { BackButton } from "@/components/BackButton";
import { DiscoveryHeader } from "@/components/discovery/DiscoveryHeader";
import { getAllWinners } from "@/lib/showcase-service";
import { getBdlsSlugIndex } from "@/lib/blog-data";
import { HallOfFameTabs } from "@/components/discovery/HallOfFameTabs";
import { getAllBuildWinners } from "@/lib/build-winner-service";
import { FOCUS_RING } from "@/components/ui/classes";
import { discoveryHref } from "@/lib/discovery-nav";
import { getLocale } from "@/lib/locale";
import { keywordsFor, pageMetadata } from "@/lib/seo";
import { SITE_URL } from "@/lib/site-url";
import { safeJsonLd } from "@/lib/json-ld";
import { breadcrumbLd, collectionPageLd } from "@/lib/structured-data";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("winnerHistory");
  const locale = await getLocale();
  return pageMetadata({
    path: "/builders-de-la-semana",
    title: t("metaTitle"),
    description: t("metaDescription"),
    locale,
    keywords: keywordsFor("bdls", locale),
  });
}

export default async function BuildersDeLaSemanaPage({ searchParams }: { searchParams: { tab?: string } }) {
  const t = await getTranslations("winnerHistory");
  const supabase = await createClient();
  const [winners, bdlsSlugs, builds] = await Promise.all([getAllWinners(), getBdlsSlugIndex(), getAllBuildWinners()]);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  let username: string | null = null;
  if (user) {
    const { data: prof } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", user.id)
      .maybeSingle();
    username = prof?.username ?? null;
  }

  const jsonLd = [
    collectionPageLd({
      name: "Builder of the Week",
      description: t("metaDescription"),
      url: `${SITE_URL}/builders-de-la-semana`,
      items: [
        ...winners.map((w) => ({
          name: `${w.name}, Builder of the Week ${w.week}`,
          url: `${SITE_URL}/${w.username}`,
          description: w.tagline || undefined,
        })),
        ...builds.map((b) => ({
          name: `${b.title}, Build of the Week ${b.week}`,
          url: `${SITE_URL}/feed?launch=${b.launchId}`,
          description: b.description || undefined,
        })),
      ],
    }),
    breadcrumbLd([
      { name: "huevsite.io", path: "/" },
      { name: "Builder of the Week", path: "/builders-de-la-semana" },
    ]),
  ];

  return (
    <main className="min-h-screen bg-[var(--bg)] font-display">
      {/* Plain <script>, NOT next/script: next/script with
          strategy="beforeInteractive" only ships the tag in the RSC flight
          payload and injects it client-side, leaving the JSON-LD out of the
          server HTML that non-JS crawlers read. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <DiscoveryHeader currentUserId={user?.id ?? null} username={username} />

      <div className="page-enter mx-auto max-w-4xl px-6 pb-24 pt-6">
        <BackButton
          label={t("back")}
          fallbackHref={discoveryHref("ranking")}
          className={`inline-flex min-h-11 items-center gap-2 rounded-lg text-[13px] font-bold text-white/65 transition-colors hover:text-white ${FOCUS_RING}`}
        />

        <header className="mb-8 mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/badge/laurel-dark.png" alt="" className="-ml-3 h-10 w-auto shrink-0 self-start sm:-ml-4 sm:h-14 sm:self-center" />
          <div className="min-w-0">
            <h1 className="text-balance text-3xl font-extrabold tracking-tighter text-white sm:text-4xl">{t("title")}</h1>
            <p className="mt-1.5 max-w-xl text-pretty text-sm leading-relaxed text-white/65">{t("subtitle")}</p>
          </div>
        </header>

        <HallOfFameTabs winners={winners} noteSlugs={bdlsSlugs} builds={builds} initialTab={searchParams.tab === "builds" ? "builds" : "builders"} />
      </div>
    </main>
  );
}
