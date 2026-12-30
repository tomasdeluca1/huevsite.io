"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight, ChevronUp } from "lucide-react";
import { ProductFavicon } from "@/components/discovery/ProductFavicon";
import { RailSection } from "@/components/discovery/RailSection";
import { WeekBadge } from "@/components/discovery/WeekBadge";
import { FOCUS_RING } from "@/components/ui/classes";
import type { BuildWinnerItem } from "@/lib/build-winner-service";
import { buildersHuntHref } from "@/lib/outbound-utm";
import { safeHref } from "@/lib/safe-url";

/**
 * El último Build of the Week, en la barra lateral. Es el premio que votó la
 * comunidad y lleva laurel. El Destacado pago de la semana (FeedPageClient.tsx)
 * va con borde punteado y su etiqueta.
 */
export function BuildWinnerCard({ build }: { build: BuildWinnerItem }) {
  const t = useTranslations("feed");
  const locale = useLocale();
  const link = safeHref(build.link, "");

  return (
    <RailSection title={t("buildOfTheWeek")} href="/builders-de-la-semana?tab=builds">
      <div className="flex min-w-0 items-start gap-3">
        <ProductFavicon title={build.title} link={build.link} faviconUrl={build.faviconUrl} size="sm" />
        <div className="min-w-0 flex-1">
          <h3 className="flex min-w-0 text-sm font-extrabold tracking-tight text-white">
            {link ? (
              <a
                href={buildersHuntHref(link)}
                target="_blank"
                rel="noopener noreferrer"
                className={`-my-3 inline-flex min-h-11 min-w-0 items-center gap-1 rounded-lg underline decoration-transparent underline-offset-4 transition-colors hover:decoration-white/40 ${FOCUS_RING}`}
              >
                <span className="truncate">{build.title}</span>
                <ArrowUpRight size={13} aria-hidden className="shrink-0 text-white/50" />
              </a>
            ) : (
              <span className="truncate">{build.title}</span>
            )}
          </h3>
          <div className="flex min-w-0 items-center gap-3 text-xs text-white/65">
            <Link
              href={`/${build.username}?from=feed&return_to=/feed`}
              className={`inline-flex min-h-11 min-w-0 items-center rounded-lg font-semibold transition-colors hover:text-white lg:min-h-7 ${FOCUS_RING}`}
            >
              <span className="truncate">@{build.username}</span>
            </Link>
            <span className="inline-flex shrink-0 items-center gap-0.5 font-bold tabular-nums">
              <ChevronUp size={13} aria-hidden />
              {t("buildWinnerVotes", { count: build.upvoteCount })}
            </span>
          </div>
          <WeekBadge week={build.week} locale={locale} />
        </div>
      </div>
    </RailSection>
  );
}
