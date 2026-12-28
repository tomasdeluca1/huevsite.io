"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight, ChevronUp } from "lucide-react";
import { BuilderAvatar } from "@/components/discovery/BuilderAvatar";
import { ProductFavicon } from "@/components/discovery/ProductFavicon";
import { WeekBadge } from "@/components/discovery/WeekBadge";
import { FOCUS_RING, SECONDARY_BUTTON } from "@/components/ui/classes";
import type { BuildWinnerItem } from "@/lib/build-winner-service";
import { buildersHuntHref } from "@/lib/outbound-utm";
import { safeHref } from "@/lib/safe-url";

/**
 * El último Build of the Week, arriba de los lanzamientos. Es el premio que
 * votó la comunidad: lleva laurel y borde lleno. El sponsor
 * (BuildOfTheWeek.tsx) va con borde punteado y su etiqueta.
 */
export function BuildWinnerCard({ build }: { build: BuildWinnerItem }) {
  const t = useTranslations("feed");
  const locale = useLocale();
  const link = safeHref(build.link, "");

  return (
    <section
      aria-labelledby="build-winner-title"
      className="rounded-2xl border border-[var(--accent-mid)] bg-[var(--surface)] p-3 sm:p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-[13px] font-extrabold tracking-tight text-white">{t("buildOfTheWeek")}</p>
        <WeekBadge week={build.week} locale={locale} />
      </div>
      <div className="flex min-w-0 items-start gap-3 sm:items-center sm:gap-4">
        <ProductFavicon title={build.title} link={build.link} faviconUrl={build.faviconUrl} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 id="build-winner-title" className="line-clamp-2 text-balance break-words text-lg font-extrabold leading-snug tracking-tight text-white">
            {build.title}
          </h2>
          {build.description && (
            <p className="mt-0.5 line-clamp-2 text-pretty text-[13px] leading-snug text-white/70">{build.description}</p>
          )}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href={`/${build.username}?from=feed&return_to=/feed`}
            className={`inline-flex min-h-11 min-w-0 items-center gap-2 rounded-lg text-[13px] font-semibold text-white/75 transition-colors hover:text-white ${FOCUS_RING}`}
          >
            <BuilderAvatar name={build.name} image={build.image} size={24} />
            <span className="truncate">@{build.username}</span>
          </Link>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold tabular-nums text-white/75">
            <ChevronUp size={14} aria-hidden />
            {t("buildWinnerVotes", { count: build.upvoteCount })}
          </span>
        </div>
        {link && (
          <a href={buildersHuntHref(link)} target="_blank" rel="noopener noreferrer" className={`${SECONDARY_BUTTON} shrink-0 !px-3.5 !text-[13px]`}>
            {t("buildWinnerVisit")} <ArrowUpRight size={14} aria-hidden />
          </a>
        )}
      </div>
    </section>
  );
}
