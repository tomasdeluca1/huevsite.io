"use client";

import { useState, useEffect, useCallback, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { GitCommitHorizontal, Trophy, WifiOff, type LucideIcon } from "lucide-react";
import { LeaderboardControls } from "@/components/leaderboard/LeaderboardControls";
import { LeaderboardPodium, PodiumSkeleton } from "@/components/leaderboard/LeaderboardPodium";
import { LeaderboardRows, RowsSkeleton } from "@/components/leaderboard/LeaderboardRows";
import { MyPosition } from "@/components/leaderboard/MyPosition";
import { effectiveSort, type CommitsRange, type LbProfile, type PrimaryTab } from "@/components/leaderboard/ranking";
import { SECONDARY_BUTTON } from "@/components/ui/classes";
import { HuevSpinner } from "@/components/ui/HuevLoader";

const PAGE_SIZE = 50;
const PODIUM_SIZE = 3;

export function LeaderboardClient({ currentUserId }: { currentUserId?: string | null }) {
  const t = useTranslations("leaderboard");
  const [tab, setTab] = useState<PrimaryTab>("score");
  const [commitsRange, setCommitsRange] = useState<CommitsRange>("year");
  const [profiles, setProfiles] = useState<LbProfile[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [loadError, setLoadError] = useState<"initial" | "more" | null>(null);
  const sortSignal = useRef<AbortSignal | null>(null);

  const sort = effectiveSort(tab, commitsRange);

  const load = useCallback(async (pageToLoad: number, signal: AbortSignal) => {
    const reset = pageToLoad === 0;
    setLoadError(null);
    reset ? setIsLoading(true) : setIsFetchingMore(true);
    try {
      // Pass a non-"score" (but valid) filter so the API does NOT pin winners/Pro
      // to the top. A ranking must be pure metric order or the rank numbers lie.
      const filterParam = sort === "score" || sort.startsWith("commits") ? "created_at" : sort;
      const res = await fetch(`/api/explore?page=${pageToLoad}&limit=${PAGE_SIZE}&sort=${sort}&filter=${filterParam}&q=`, { signal });
      if (!res.ok) throw new Error(`Explore API returned ${res.status}`);
      const data = await res.json();
      if (signal.aborted) return;
      const incoming: LbProfile[] = data.profiles || [];
      setProfiles((prev) => (reset ? incoming : [...prev, ...incoming]));
      setHasMore(Boolean(data.hasMore));
      setPage(pageToLoad);
    } catch (e) {
      if (!signal.aborted) {
        console.error("Leaderboard fetch error", e);
        setLoadError(reset ? "initial" : "more");
      }
    } finally {
      if (!signal.aborted) {
        setIsLoading(false);
        setIsFetchingMore(false);
      }
    }
  }, [sort]);

  useEffect(() => {
    const controller = new AbortController();
    sortSignal.current = controller.signal;
    load(0, controller.signal);
    return () => controller.abort();
  }, [load]);

  // Load more and both retries share the signal of the current sort.
  const loadPage = (pageToLoad: number) => {
    const signal = sortSignal.current;
    if (!signal || signal.aborted) return;
    load(pageToLoad, signal);
  };

  const myIndex = currentUserId ? profiles.findIndex((p) => p.id === currentUserId) : -1;
  const rest = profiles.slice(PODIUM_SIZE);

  const results = isLoading ? (
    <div aria-busy="true" className="flex flex-col gap-4">
      <p role="status" className="sr-only">{t("loading")}</p>
      <PodiumSkeleton />
      <RowsSkeleton />
    </div>
  ) : loadError === "initial" ? (
    <Notice icon={WifiOff} title={t("loadError")} body={t("loadErrorHint")} alert>
      <button type="button" onClick={() => loadPage(0)} className={SECONDARY_BUTTON}>{t("retry")}</button>
    </Notice>
  ) : profiles.length === 0 ? (
    <Notice
      icon={tab === "commits" ? GitCommitHorizontal : Trophy}
      title={t(tab === "commits" ? "emptyCommits" : "empty")}
      body={t(tab === "commits" ? "emptyCommitsHint" : "emptyHint")}
    >
      <Link href="/explore" className={SECONDARY_BUTTON}>{t("exploreBuilders")}</Link>
    </Notice>
  ) : (
    <div className="flex flex-col gap-4">
      {myIndex >= 0 && <MyPosition profile={profiles[myIndex]} rank={myIndex + 1} sort={sort} />}
      <LeaderboardPodium profiles={profiles.slice(0, PODIUM_SIZE)} sort={sort} currentUserId={currentUserId} />
      {rest.length > 0 && (
        <LeaderboardRows profiles={rest} firstRank={PODIUM_SIZE + 1} sort={sort} currentUserId={currentUserId} />
      )}
      {hasMore && (
        <div className="mt-4 flex flex-col items-center gap-3">
          {loadError === "more" && (
            <p role="alert" className="text-center text-sm text-white/75">{t("loadMoreError")}</p>
          )}
          <button type="button" onClick={() => loadPage(page + 1)} disabled={isFetchingMore} className={SECONDARY_BUTTON}>
            {isFetchingMore ? (
              <><HuevSpinner size={16} /> {t("loading")}</>
            ) : (
              t(loadError === "more" ? "retry" : "loadMore")
            )}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <LeaderboardControls tab={tab} onTab={setTab} range={commitsRange} onRange={setCommitsRange} />
      <section aria-labelledby="ranking-heading">
        <h2 id="ranking-heading" className="sr-only">{t(`tab_${tab}`)}</h2>
        {results}
      </section>
    </div>
  );
}

/** Vacío y error: mismo molde, siempre con el próximo paso. */
function Notice({ icon: Icon, title, body, alert, children }: {
  icon: LucideIcon; title: string; body: string; alert?: boolean; children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-white/15 px-6 py-16 text-center">
      <Icon size={24} aria-hidden className="text-white/50" />
      <div>
        <p role={alert ? "alert" : undefined} className="text-balance text-base font-bold text-white">{title}</p>
        <p className="mx-auto mt-1 max-w-sm text-pretty text-sm leading-relaxed text-white/65">{body}</p>
      </div>
      {children}
    </div>
  );
}
