import { createClient } from "@/lib/supabase/server";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { LeaderboardClient } from "@/components/leaderboard/LeaderboardClient";
import { DiscoveryHeader } from "@/components/discovery/DiscoveryHeader";
import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { keywordsFor, pageMetadata } from "@/lib/seo";
import { SITE_URL } from "@/lib/site-url";
import { safeJsonLd } from "@/lib/json-ld";
import { breadcrumbLd, collectionPageLd } from "@/lib/structured-data";
import { Logo } from "@/components/brand/Logo";
import { HuevsiteFamily } from "@/components/seo/HuevsiteFamily";
import { SECONDARY_BUTTON } from "@/components/ui/classes";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("leaderboard");
  const locale = await getLocale();
  // The canonical keeps ?from=dashboard from forking the URL.
  return pageMetadata({
    path: "/leaderboard",
    title: t("metaTitle"),
    description: t("metaDescription"),
    socialDescription: t("metaOgDescription"),
    locale,
    keywords: keywordsFor("leaderboard", locale),
  });
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const supabase = await createClient();
  const params = await searchParams;
  const fromDashboard = params.from === "dashboard";
  const t = await getTranslations("leaderboard");
  const tFooter = await getTranslations("footer");

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The ranking rows are fetched client-side by LeaderboardClient, so there's
  // no ItemList to emit here — collectionPageLd omits mainEntity when empty
  // rather than declaring a zero-item list.
  const jsonLd = [
    collectionPageLd({
      name: t("metaTitle"),
      description: t("metaDescription"),
      url: `${SITE_URL}/leaderboard`,
      items: [],
    }),
    breadcrumbLd([
      { name: "huevsite.io", path: "/" },
      { name: t("metaTitle"), path: "/leaderboard" },
    ]),
  ];

  return (
    <div
      className="min-h-screen font-display flex flex-col"
      style={{ background: "radial-gradient(circle at 50% 0%, rgba(200,255,0,0.06), transparent 720px), var(--bg)" }}
    >
      {/* Plain <script>, NOT next/script: next/script with
          strategy="beforeInteractive" only ships the tag in the RSC flight
          payload and injects it client-side, leaving the JSON-LD out of the
          server HTML that non-JS crawlers read. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <DiscoveryHeader currentUserId={user?.id ?? null} />

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 pb-24 pt-8 md:px-10 md:pt-10">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <div className="min-w-0 max-w-xl">
            <h1 className="text-balance text-3xl font-extrabold tracking-tighter sm:text-4xl">
              {t("titleLine1")} {t("titleLine2")}
            </h1>
            <p className="mt-3 text-pretty text-sm leading-relaxed text-[var(--text-dim)]">{t("subtitle")}</p>
          </div>
          <Link href="/builders-de-la-semana" className={SECONDARY_BUTTON}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/badge/laurel-dark.png" alt="" className="h-5 w-auto" />
            {t("winnerBadge")}
          </Link>
        </header>
        <LeaderboardClient currentUserId={user?.id} />
      </main>

      <HuevsiteFamily />

      {/* FOOTER */}
      <footer className="py-10 px-6 border-t border-[var(--border)] flex flex-col md:flex-row items-center justify-between gap-4 max-w-[1440px] mx-auto w-full">
        <div className="flex flex-col items-center md:items-start gap-1">
          <Logo className="h-5 w-auto opacity-70" />
          <div className="text-xs text-[var(--text-dim)]">{t("footerTagline")}</div>
        </div>
        <div className="flex gap-6">
          <Link href="/explore" className="text-xs font-mono text-[var(--text-muted)] hover:text-white transition-colors">{t("navExplore")}</Link>
          <Link href="/mcp" className="text-xs font-mono text-[var(--text-muted)] hover:text-white transition-colors">{tFooter("agents")}</Link>
          <Link href="/feed" className="text-xs font-mono text-[var(--text-muted)] hover:text-white transition-colors">{t("footerFeed")}</Link>
        </div>
      </footer>
    </div>
  );
}
