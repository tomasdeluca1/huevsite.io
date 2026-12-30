"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight, ChevronUp } from "lucide-react";
import { BuilderAvatar } from "@/components/discovery/BuilderAvatar";
import { DiscoveryLink } from "@/components/discovery/DiscoveryLink";
import { ProductFavicon } from "@/components/discovery/ProductFavicon";
import { WeekBadge } from "@/components/discovery/WeekBadge";
import { CARD, FOCUS_RING, SECONDARY_BUTTON } from "@/components/ui/classes";
import type { BuildWinnerItem } from "@/lib/build-winner-service";
import { buildersHuntHref } from "@/lib/outbound-utm";
import { safeHref } from "@/lib/safe-url";

/** Los productos que ganaron el Build of the Week, del más nuevo al más viejo. */
export function BuildsHistory({ builds }: { builds: BuildWinnerItem[] }) {
  const t = useTranslations("winnerHistory");
  const locale = useLocale();

  if (builds.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-white/15 px-6 py-14 text-center">
        <h2 className="text-balance text-xl font-extrabold tracking-tight text-white">{t("buildsEmptyTitle")}</h2>
        <p className="mx-auto mt-2 max-w-sm text-pretty text-sm leading-relaxed text-white/65">{t("buildsEmptyBody")}</p>
        <DiscoveryLink section="hunt" variant="card-cta" className="mt-6" />
      </div>
    );
  }

  return (
    <>
      <p className="mb-4 flex min-h-11 items-center text-pretty text-sm text-white/65">{t("buildsIntro")}</p>
      <ol className="grid gap-3 sm:grid-cols-2">
        {builds.map((build) => {
          const link = safeHref(build.link, "");
          return (
            <li key={build.week} className={`${CARD} flex min-w-0 flex-col gap-4 p-4`}>
              <div className="flex items-center justify-between gap-3">
                <WeekBadge week={build.week} locale={locale} />
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold tabular-nums text-white/75">
                  <ChevronUp size={14} aria-hidden />
                  {t("votes", { count: build.upvoteCount })}
                </span>
              </div>
              <div className="flex min-w-0 items-center gap-3">
                <ProductFavicon title={build.title} link={build.link} faviconUrl={build.faviconUrl} size="lg" />
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-extrabold tracking-tight text-white">{build.title}</h2>
                  {build.description && (
                    <p className="line-clamp-2 text-pretty text-[13px] leading-snug text-white/65">{build.description}</p>
                  )}
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between gap-3">
                <Link
                  href={`/${build.username}`}
                  className={`inline-flex min-h-11 min-w-0 items-center gap-2 rounded-lg text-[13px] font-semibold text-white/75 transition-colors hover:text-white ${FOCUS_RING}`}
                >
                  <BuilderAvatar name={build.name} image={build.image} size={28} />
                  <span className="truncate">@{build.username}</span>
                </Link>
                {link && (
                  <a href={buildersHuntHref(link)} target="_blank" rel="noopener noreferrer" className={`${SECONDARY_BUTTON} shrink-0 !px-3.5 !text-[13px]`}>
                    {t("visitProduct")} <ArrowUpRight size={14} aria-hidden />
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
