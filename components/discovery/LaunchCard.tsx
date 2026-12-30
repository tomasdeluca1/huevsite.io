"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowUpRight, BadgeCheck, ChevronUp } from "lucide-react";
import { trackClick } from "@/components/analytics/AnalyticsTracker";
import { ProductFavicon } from "@/components/discovery/ProductFavicon";
import { ShareMenu } from "@/components/share/ShareMenu";
import { CARD, FOCUS_RING } from "@/components/ui/classes";
import type { LaunchFeedItem } from "@/lib/launch-service";
import { buildersHuntHref } from "@/lib/outbound-utm";
import { safeHref } from "@/lib/safe-url";
import { launchShareUrl } from "@/lib/share-utils";
import { trackEvent } from "@/lib/track";

const ACTION = `relative z-10 inline-flex min-h-11 items-center rounded-lg transition-colors hover:text-white md:min-h-8 ${FOCUS_RING}`;

interface Props {
  launch: LaunchFeedItem;
  /** null cuando el orden no es un ranking (Recientes). */
  rank: number | null;
  voted: boolean;
  highlighted: boolean;
  onVote: () => void;
}

/** Un lanzamiento de Builders Hunt. Toda la tarjeta abre el producto; votar, autor y compartir van arriba. */
export function LaunchCard({ launch, rank, voted, highlighted, onVote }: Props) {
  const t = useTranslations("feed");
  const link = safeHref(launch.link, "");
  const live = launch.launch?.live || 0;
  const stack = launch.stack.slice(0, 3);

  return (
    <li
      id={`launch-${launch.id}`}
      className={`${CARD} relative flex min-w-0 scroll-mt-40 items-start gap-3 p-3 hover:border-white/25 sm:gap-4 sm:p-4 md:scroll-mt-24 lg:scroll-mt-44 ${
        launch.featured ? "!border-[var(--accent-mid)]" : ""
      } ${highlighted ? "launch-highlight" : ""}`}
    >
      {rank !== null && (
        <span className="hidden w-6 shrink-0 self-center text-center text-sm font-extrabold tabular-nums text-white/60 sm:block">{rank}</span>
      )}
      <ProductFavicon title={launch.title} link={launch.link} faviconUrl={launch.faviconUrl} size="lg" />

      <div className="min-w-0 flex-1">
        <h2 className="flex min-w-0 items-center gap-1.5 text-base font-extrabold leading-snug tracking-tight text-white">
          {link ? (
            <a
              href={buildersHuntHref(link)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackClick(launch.userId, launch.blockId)}
              className={`min-w-0 truncate after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[var(--accent)]`}
            >
              {launch.title}
            </a>
          ) : (
            <span className="truncate">{launch.title}</span>
          )}
          {launch.user.pro && <BadgeCheck size={15} aria-label="Pro" className="shrink-0 text-[var(--accent)]" />}
          {link && <ArrowUpRight size={14} aria-hidden className="shrink-0 text-white/50" />}
        </h2>
        {launch.description && (
          <p className="mt-0.5 line-clamp-2 text-pretty text-[13px] leading-snug text-white/70">{launch.description}</p>
        )}
        <div className="-mb-2 mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 text-xs text-white/60 md:mb-0 md:mt-1">
          {rank !== null && <span className="font-bold tabular-nums sm:hidden">#{rank}</span>}
          <Link href={`/${launch.user.username}?from=feed&return_to=/feed`} className={`${ACTION} min-w-0 font-semibold`}>
            <span className="truncate">@{launch.user.username}</span>
          </Link>
          {live > 0 && <span className="font-semibold text-[var(--accent)]">{t("liveBadge", { n: live })}</span>}
          {stack.length > 0 && <span className="hidden min-w-0 truncate md:block">{stack.join(" · ")}</span>}
        </div>
      </div>

      <div className="relative z-10 flex shrink-0 items-center gap-1.5 self-center max-sm:flex-col">
        <ShareMenu
          url={launchShareUrl(launch.id)}
          title={launch.title}
          text={t("shareLaunchText", { title: launch.title })}
          label={t("shareLaunchLabel", { title: launch.title })}
          onShare={(channel) => trackEvent("launch_share_click", { launchId: launch.id, channel })}
          className={`grid h-11 w-12 place-items-center rounded-xl text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white active:bg-white/10 ${FOCUS_RING}`}
        />
        <button
          type="button"
          onClick={onVote}
          aria-pressed={voted}
          aria-label={t("upvoteLabel", { title: launch.title, count: launch.upvoteCount || 0 })}
          className={`flex h-14 w-12 flex-col items-center justify-center gap-0.5 rounded-xl border transition-[color,background-color,border-color,transform] motion-safe:active:scale-95 max-sm:-order-1 ${
            voted
              ? "border-[var(--accent)] bg-[var(--accent)] text-black"
              : "border-white/15 text-white/80 hover:border-[var(--accent)] hover:text-white"
          } ${FOCUS_RING}`}
        >
          <ChevronUp size={18} strokeWidth={2.6} aria-hidden />
          <span aria-hidden className="text-sm font-extrabold leading-none tabular-nums">{launch.upvoteCount || 0}</span>
        </button>
      </div>
    </li>
  );
}
