"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { ChevronUp, Zap } from "lucide-react";
import { BuilderAvatar } from "@/components/discovery/BuilderAvatar";
import { BuildWinnerCard } from "@/components/discovery/BuildWinnerCard";
import { ProductFavicon } from "@/components/discovery/ProductFavicon";
import { RailSection } from "@/components/discovery/RailSection";
import { ShareMenu } from "@/components/share/ShareMenu";
import { FOCUS_RING, SECONDARY_BUTTON } from "@/components/ui/classes";
import type { BuildWinnerItem } from "@/lib/build-winner-service";
import { buildBoostCheckoutUrl } from "@/lib/lemon-checkout-url";
import { launchShareUrl } from "@/lib/share-utils";
import { trackEvent } from "@/lib/track";
import { HuevSkeleton } from "@/components/ui/HuevLoader";

interface RailBuilder { username: string; name: string; image: string | null }

/** Lo que usa la barra de GET /api/feed/sidebar. */
interface SidebarData {
  winner: RailBuilder | null;
  topBuilders: (RailBuilder & { score: number })[];
  topCommits: { year: (RailBuilder & { commits: number })[] };
}

export interface RailWeekLaunch {
  id: string;
  userId: string;
  title?: string;
  link?: string;
  faviconUrl?: string;
  upvoteCount: number;
  featured?: boolean;
}

const ROW = `flex min-h-11 min-w-0 items-center gap-2.5 rounded-lg text-[13px] text-white/75 transition-colors hover:text-white active:text-white lg:min-h-9 ${FOCUS_RING}`;

function RankedBuilders({ builders }: { builders: (RailBuilder & { value: number })[] }) {
  return (
    <ol>
      {builders.map((b, i) => (
        <li key={b.username}>
          <Link href={`/${b.username}`} className={ROW}>
            <span className="w-3 shrink-0 text-xs tabular-nums text-white/60">{i + 1}</span>
            <BuilderAvatar name={b.name} image={b.image} size={24} />
            <span className="min-w-0 flex-1 truncate">{b.name}</span>
            <span className="shrink-0 font-extrabold tabular-nums text-white">{b.value}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** Mismo alto que los bloques reales, para que la barra no salte al cargar. */
function RailSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden className="border-t border-[var(--border)] py-4 first:border-t-0 first:pt-0">
      <div className="mb-1 flex min-h-11 items-center lg:min-h-8"><HuevSkeleton className="h-3 w-28 rounded" /></div>
      {[...Array(rows)].map((_, i) => (
        <div key={i} className="flex min-h-11 items-center gap-2.5 lg:min-h-9">
          <HuevSkeleton className="h-6 w-6 shrink-0 rounded-full" />
          <HuevSkeleton soft className="h-3 flex-1 rounded" />
        </div>
      ))}
    </div>
  );
}

/**
 * La barra lateral de Builders Hunt. En desktop ocupa todo el alto que deja el
 * header (--header-h, lo define la página) y se desplaza por dentro si no entra.
 * En celular va debajo de la lista.
 */
export function DiscoveryRail({
  currentUserId,
  weekLaunches,
  buildWinner,
}: {
  currentUserId?: string | null;
  weekLaunches?: RailWeekLaunch[];
  buildWinner?: BuildWinnerItem | null;
}) {
  const t = useTranslations("discovery");
  const [data, setData] = useState<SidebarData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    fetch("/api/feed/sidebar")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Sidebar request failed: ${r.status}`))))
      .then((d) => {
        if (alive) setData(d);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  const myIdx =
    weekLaunches && currentUserId ? weekLaunches.findIndex((l) => l.userId === currentUserId) : -1;
  const myLaunch = myIdx >= 0 ? weekLaunches![myIdx] : null;
  const boostUrl = myLaunch && !myLaunch.featured ? buildBoostCheckoutUrl(myLaunch.id, currentUserId) : null;

  return (
    <aside
      aria-label={t("railLabel")}
      className="custom-scrollbar w-full min-w-0 border-t border-[var(--border)] pt-6 lg:sticky lg:top-[var(--header-h)] lg:h-[calc(100dvh-var(--header-h))] lg:w-[344px] lg:shrink-0 lg:overflow-y-auto lg:overscroll-contain lg:border-l lg:border-t-0 lg:pb-2 lg:pl-6 lg:pr-1 lg:pt-5"
    >
      {/* Solo para quien ya lanzó esta semana. Para postular está el botón de arriba. */}
      {myLaunch && (
        <RailSection title={t("railYourLaunchLabel")}>
          <div className="flex min-w-0 items-center gap-3">
            <ProductFavicon title={myLaunch.title || ""} link={myLaunch.link} faviconUrl={myLaunch.faviconUrl} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold tabular-nums text-white">{t("railYourRank", { rank: myIdx + 1 })}</p>
              <p className="mt-0.5 flex items-center gap-1 text-xs tabular-nums text-white/65">
                <ChevronUp size={13} aria-hidden /> {myLaunch.upvoteCount} · {t("railShareNudge")}
              </p>
            </div>
            <ShareMenu
              url={launchShareUrl(myLaunch.id)}
              title={myLaunch.title || "Builders Hunt"}
              text={t("railShareText", { title: myLaunch.title || t("railYourLaunchLabel") })}
              label={t("railShareCta")}
              onShare={(channel) => trackEvent("launch_share_click", { launchId: myLaunch.id, source: "rail", channel })}
              className={`grid h-11 w-11 place-items-center rounded-xl border border-white/15 text-white/80 transition-colors hover:border-white/30 hover:text-white active:bg-white/[0.06] ${FOCUS_RING}`}
            />
          </div>
          {/* Launch boost: one-off $12 to pin the launch as featured for 7 days.
              Pro launches are auto-featured, so this only shows for
              non-featured ones, and only when the Lemon product is wired. */}
          {boostUrl && (
            <a
              href={boostUrl}
              onClick={() => trackEvent("launch_boost_click", { launchId: myLaunch.id })}
              className={`${SECONDARY_BUTTON} mt-3 w-full !px-3 !text-[13px]`}
            >
              <Zap size={14} aria-hidden /> {t("railBoostCta")}
            </a>
          )}
          {myLaunch.featured && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-[var(--accent)]">
              <Zap size={13} aria-hidden /> {t("railBoosted")}
            </p>
          )}
        </RailSection>
      )}

      {data?.winner && (
        <RailSection title={t("railWinnerLabel")} href="/builders-de-la-semana">
          <Link href={`/${data.winner.username}`} className={`${ROW} !min-h-12`}>
            <BuilderAvatar name={data.winner.name} image={data.winner.image} size={40} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-extrabold text-white">{data.winner.name}</span>
              <span className="block truncate text-xs text-white/60">@{data.winner.username}</span>
            </span>
          </Link>
        </RailSection>
      )}

      {buildWinner && <BuildWinnerCard build={buildWinner} />}

      {!data && !failed && <><RailSkeleton rows={1} /><RailSkeleton rows={5} /><RailSkeleton rows={3} /></>}

      {failed && (
        <div className="border-t border-[var(--border)] py-4 first:border-t-0 first:pt-0">
          <p role="alert" className="text-pretty text-[13px] text-white/75">{t("railError")}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className={`${SECONDARY_BUTTON} mt-3 !px-4 !text-[13px]`}>
            {t("railRetry")}
          </button>
        </div>
      )}

      {data && data.topBuilders.length > 0 && (
        <RailSection title={t("railTopLabel")} href="/leaderboard">
          <RankedBuilders builders={data.topBuilders.map((b) => ({ ...b, value: b.score }))} />
        </RailSection>
      )}

      {data && data.topCommits.year.length > 0 && (
        <RailSection title={t("railCommitsLabel")} href="/leaderboard">
          <RankedBuilders builders={data.topCommits.year.map((b) => ({ ...b, value: b.commits }))} />
        </RailSection>
      )}
    </aside>
  );
}
