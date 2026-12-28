"use client";

import { useEffect, useState, useRef, Suspense, useMemo, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Activity as ActivityIcon, AlertCircle, ArrowUpRight, CalendarClock, Rocket, UserPlus, type LucideIcon } from "lucide-react";
import { formatLaunchDate, isWeeklyLimitReached, type WeeklyQuota } from "@/lib/launch-limit";
import type { BuildWinnerItem } from "@/lib/build-winner-service";
import type { LaunchFeedItem } from "@/lib/launch-service";
import { parseLaunchShareParams } from "@/lib/launch-share";
import { parseLaunchSort, type LaunchSort } from "@/lib/launch-sort";
import { SUBMIT_BUILD_HREF } from "@/lib/launch-submission";
import { ActivityCard, type Activity } from "@/components/discovery/ActivityCard";
import { DiscoveryRail } from "@/components/discovery/DiscoveryRail";
import { DiscoveryHeader } from "@/components/discovery/DiscoveryHeader";
import { BuildOfTheWeek } from "@/components/discovery/BuildOfTheWeek";
import { BuildWinnerCard } from "@/components/discovery/BuildWinnerCard";
import { LaunchCard } from "@/components/discovery/LaunchCard";
import { CARD, FOCUS_RING, PAGE_SHELL, PRIMARY_BUTTON, SCROLL_ROW, SECONDARY_BUTTON, STICKY_TOOLBAR } from "@/components/ui/classes";
import { Segmented } from "@/components/ui/Segmented";
import { sponsorUrl, weeklySponsorHref, type Sponsor } from "@/lib/sponsor";
import { HuevSkeleton } from "@/components/ui/HuevLoader";

const PAGE_BACKGROUND = "radial-gradient(circle at 50% 0%, rgba(200,255,0,0.06), transparent 720px), var(--bg)";

/** Vacío y error: mismo molde, siempre con el próximo paso. */
function Notice({ icon: Icon, title, body, alert, children }: { icon: LucideIcon; title: string; body?: string; alert?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-white/15 px-6 py-14 text-center">
      <Icon size={24} aria-hidden className="text-white/50" />
      <div>
        <h3 role={alert ? "alert" : undefined} className="text-balance text-lg font-extrabold tracking-tight text-white">{title}</h3>
        {body && <p className="mx-auto mt-1.5 max-w-sm text-pretty text-sm leading-relaxed text-white/65">{body}</p>}
      </div>
      {children}
    </div>
  );
}

function LaunchSkeletons() {
  return (
    <div aria-hidden className="space-y-2.5">
      {[...Array(6)].map((_, i) => (
        <div key={i} className={`${CARD} flex items-center gap-3 p-3 sm:gap-4 sm:p-4`}>
          <HuevSkeleton className="h-14 w-14 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <HuevSkeleton className="h-4 w-1/2 rounded" />
            <HuevSkeleton soft className="h-3 w-4/5 rounded" />
            <HuevSkeleton soft className="h-3 w-1/4 rounded" />
          </div>
          <HuevSkeleton soft className="h-14 w-12 shrink-0 rounded-xl" />
        </div>
      ))}
    </div>
  );
}

function ActivitySkeletons({ count }: { count: number }) {
  return (
    <div aria-hidden className="space-y-2.5">
      {[...Array(count)].map((_, i) => (
        <div key={i} className={`${CARD} flex items-start gap-3 p-4`}>
          <HuevSkeleton className="h-11 w-11 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2 pt-1">
            <HuevSkeleton className="h-4 w-1/3 rounded" />
            <HuevSkeleton soft className="h-3 w-2/3 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface FeedPageProps {
  /** El espacio del sponsor, no el premio. */
  showBuildOfTheWeek: boolean;
  /** El último Build of the Week. Sin ganador no se muestra nada. */
  buildWinner?: BuildWinnerItem | null;
}

function FeedContent({ showBuildOfTheWeek, buildWinner }: FeedPageProps) {
  const t = useTranslations("feed");
  const locale = useLocale();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [tab, setTab] = useState<"activity" | "launches">("launches");
  const [audienceFilter, setAudienceFilter] = useState<"all" | "following">("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [launches, setLaunches] = useState<LaunchFeedItem[]>([]);
  const searchParams = useSearchParams();
  // Shared launch deep-link: /feed?launch=<id> scrolls to the card and lights
  // it up so shared links land on the product itself. Old ?week= links still parse.
  const { launchId: sharedLaunchId } = parseLaunchShareParams(
    searchParams.get("launch"),
    searchParams.get("week")
  );
  const [launchSort, setLaunchSort] = useState<LaunchSort>(parseLaunchSort(searchParams.get("sort")));
  const [launchLoadError, setLaunchLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [votedIds, setVotedIds] = useState<string[]>([]);
  const [sponsor, setSponsor] = useState<Sponsor | null>(null);
  const [weeklyQuota, setWeeklyQuota] = useState<WeeklyQuota | null>(null);
  const [stackFilter, setStackFilter] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const highlightDone = useRef(false);
  const pendingVotes = useRef(new Set<string>());
  const supabase = createClient();

  useEffect(() => {
    setPage(1);
    setActivities([]);
    setError(null);
  }, [tab, audienceFilter]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadData() {
      if (tab === "launches" || page === 1) setLoading(true);
      else setLoadingMore(true);
      setError(null);
      if (tab === "launches") {
        setLaunchLoadError(false);
        setSponsor(null);
      }

      try {
        const { data: authData } = await supabase.auth.getUser();
        if (signal.aborted) return;
        setCurrentUserId(authData.user?.id || null);

        if (tab === "launches") {
          const response = await fetch(`/api/launches?sort=${launchSort}`, { signal });
          if (!response.ok) throw new Error(`Launches request failed: ${response.status}`);
          const data = await response.json();
          if (signal.aborted) return;
          if (!Array.isArray(data.launches)) throw new Error("Invalid launches response");
          setLaunches(data.launches);
          setVotedIds(data.votedIds ?? []);
          setSponsor(data.sponsor ?? null);
          setWeeklyQuota(data.weeklyQuota ?? null);
          setTotalPages(1);
        } else {
          const activityTab = audienceFilter === "following" ? "following" : "global";
          // Fetch more items to ensure we can group them into at least 5 users
          const response = await fetch(`/api/social/feed?tab=${activityTab}&page=${page}&limit=25`, { signal });
          const data = await response.json();
          if (signal.aborted) return;
          if (data.error) {
            setError(data.error);
            if (page === 1) setActivities([]);
            return;
          }
          const newActivities = data.activities ?? [];
          if (page === 1) setActivities(newActivities);
          else setActivities(prev => [...prev, ...newActivities]);
          setTotalPages(data.totalPages ?? 1);
        }
      } catch (cause) {
        if (signal.aborted) return;
        if (tab === "launches") {
          setLaunches([]);
          setVotedIds([]);
          setLaunchLoadError(true);
        } else {
          console.error(cause);
          setError("load");
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    }
    loadData();
    return () => controller.abort();
  }, [tab, page, audienceFilter, supabase, launchSort, retry]);

  // Infinite scroll observer
  useEffect(() => {
    if (tab !== "activity" || loading || loadingMore || error || page >= totalPages) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setPage(p => p + 1);
        }
      },
      { threshold: 1.0 }
    );

    const target = document.querySelector("#feed-end-marker");
    if (target) observer.observe(target);

    return () => observer.disconnect();
  }, [tab, loading, loadingMore, error, page, totalPages]);

  const activityGroups = useMemo(() => {
    const groups: Activity[][] = [];
    activities.forEach((acc: Activity) => {
      const last = groups[groups.length - 1];
      if (last && last[0].user.id === acc.user.id) last.push(acc);
      else groups.push([acc]);
    });
    return groups;
  }, [activities]);

  const toggleUpvote = async (launchId: string, voted: boolean) => {
    if (!currentUserId) {
      window.location.href = `/login?next=${encodeURIComponent(`/feed?launch=${launchId}`)}`;
      return;
    }
    if (pendingVotes.current.has(launchId)) return;
    pendingVotes.current.add(launchId);

    const applyVote = (hasVote: boolean, delta: number) => {
      setVotedIds(prev => (hasVote ? [...prev, launchId] : prev.filter(id => id !== launchId)));
      setLaunches(prev => prev.map((l) => (l.id === launchId ? { ...l, upvoteCount: (l.upvoteCount || 0) + delta } : l)));
    };
    const delta = voted ? -1 : 1;
    applyVote(!voted, delta);
    try {
      const res = await fetch(`/api/launches/${launchId}/upvote`, { method: voted ? "DELETE" : "POST" });
      if (!res.ok) throw new Error(`Upvote failed: ${res.status}`);
      const data = await res.json();
      if (typeof data.upvoteCount === "number") {
        setLaunches(prev => prev.map((l) => (l.id === launchId ? { ...l, upvoteCount: data.upvoteCount } : l)));
      }
    } catch (cause) {
      console.error(cause);
      applyVote(voted, -delta);
    } finally {
      pendingVotes.current.delete(launchId);
    }
  };

  // Scroll to + highlight the shared launch once its card is in the DOM.
  useEffect(() => {
    if (!sharedLaunchId || highlightDone.current || loading || tab !== "launches") return;
    if (!launches.some((l) => l.id === sharedLaunchId)) return;
    highlightDone.current = true;
    const target = () => document.getElementById(`launch-${sharedLaunchId}`);
    const isCentered = () => {
      const el = target();
      if (!el) return true;
      const r = el.getBoundingClientRect();
      return Math.abs(r.top + r.height / 2 - window.innerHeight / 2) < window.innerHeight * 0.25;
    };
    requestAnimationFrame(() => {
      target()?.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightId(sharedLaunchId);
      setTimeout(() => setHighlightId(null), 6000);
    });
    // The global `html { scroll-behavior: smooth }` turns every programmatic
    // scroll into an animation, and late re-renders can cancel it mid-flight —
    // re-assert with instant (uncancellable) jumps until the card is centered.
    [900, 2000].forEach((ms) =>
      setTimeout(() => {
        if (!isCentered())
          target()?.scrollIntoView({ behavior: "instant" as ScrollBehavior, block: "center" });
      }, ms)
    );
  }, [sharedLaunchId, loading, tab, launches]);

  const stackChips = useMemo(() => {
    const freq = new Map<string, number>();
    launches.forEach((l) => l.stack.forEach((s) => freq.set(s, (freq.get(s) || 0) + 1)));
    return Array.from(freq.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6).map((e) => e[0]);
  }, [launches]);
  // The position is the one in the whole ranking, also with a stack filter on.
  const shownLaunches = launches
    .map((launch, i) => ({ launch, rank: launchSort === "new" ? null : i + 1 }))
    .filter(({ launch }) => !stackFilter || launch.stack.includes(stackFilter));
  const slotUsed = !!weeklyQuota && isWeeklyLimitReached(weeklyQuota);

  const retryButton = (
    <button type="button" onClick={() => setRetry((attempt) => attempt + 1)} className={SECONDARY_BUTTON}>
      {t("retry")}
    </button>
  );

  const launchesList = loading ? <LaunchSkeletons /> : launchLoadError ? (
    <Notice icon={AlertCircle} title={t("launchesLoadError")} alert>{retryButton}</Notice>
  ) : shownLaunches.length === 0 ? (
    <Notice icon={Rocket} title={t("launchesEmptyTitle")} body={t("launchesEmptyBody")}>
      <Link href={SUBMIT_BUILD_HREF} className={PRIMARY_BUTTON}>{t("submitBuild")}</Link>
    </Notice>
  ) : (
    <ol className="space-y-2.5">
      {shownLaunches.map(({ launch, rank }) => {
        const voted = votedIds.includes(launch.id);
        return (
          <LaunchCard
            key={launch.id}
            launch={launch}
            rank={rank}
            voted={voted}
            highlighted={highlightId === launch.id}
            onVote={() => toggleUpvote(launch.id, voted)}
          />
        );
      })}
    </ol>
  );

  const launchesTab = (
    <div className="space-y-4">
      <BuildOfTheWeek enabled={showBuildOfTheWeek} />

      {sponsor && sponsorUrl(sponsor.website_url) && (
        <a
          href={weeklySponsorHref(sponsor, "feed_weekly_sponsor")}
          target="_blank"
          rel="sponsored noopener noreferrer"
          className={`flex min-w-0 items-center gap-3 rounded-2xl border border-dashed border-white/20 p-3 transition-colors hover:border-white/40 sm:gap-4 sm:p-4 ${FOCUS_RING}`}
        >
          {sponsorUrl(sponsor.logo_url) && (
            <img src={sponsorUrl(sponsor.logo_url)} alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-lg bg-white/5 object-contain" />
          )}
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-white/65">{t("weeklySponsorLabel")}</span>
            <span className="mt-0.5 block break-words font-extrabold text-white">{sponsor.company_name}</span>
            <span className="block break-words text-[13px] text-white/70">{sponsor.tagline}</span>
          </span>
          <ArrowUpRight size={18} className="shrink-0 text-white/60" aria-hidden="true" />
        </a>
      )}

      {slotUsed && weeklyQuota.nextAvailableAt && (
        <div className="flex flex-wrap items-center gap-x-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5">
          <p className="flex min-w-0 flex-1 basis-64 items-center gap-2.5 py-1.5 text-pretty text-sm leading-relaxed text-white/80">
            <CalendarClock size={16} className="shrink-0 text-[var(--accent)]" aria-hidden />
            <span>{t("weeklySlotUsed", { date: formatLaunchDate(weeklyQuota.nextAvailableAt, locale) })}</span>
          </p>
          {weeklyQuota.existingLaunchId && (
            <a
              href={`#launch-${weeklyQuota.existingLaunchId}`}
              className={`inline-flex min-h-11 items-center rounded-lg text-sm font-bold text-white underline decoration-white/30 underline-offset-4 hover:decoration-white ${FOCUS_RING}`}
            >
              {t("weeklySlotView")}
            </a>
          )}
        </div>
      )}

      {buildWinner && <BuildWinnerCard build={buildWinner} />}

      <div className="flex flex-wrap items-center justify-between gap-x-6">
        <p className="min-w-0 flex-1 basis-72 text-pretty text-[13px] leading-relaxed text-white/65">
          <span className="font-bold text-white">{t("buildOfTheWeek")}.</span> {t("buildOfTheWeekRule")}
        </p>
        <span className="flex flex-wrap gap-x-5">
          <Link href="/builders-de-la-semana?tab=builds" className={`inline-flex min-h-11 items-center rounded-lg text-[13px] font-bold text-[var(--accent)] underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current ${FOCUS_RING}`}>
            {t("buildOfTheWeekWinners")}
          </Link>
          {!showBuildOfTheWeek && (
            <Link href="/feed/sponsor" className={`inline-flex min-h-11 items-center gap-1 rounded-lg text-[13px] text-white/65 transition-colors hover:text-white ${FOCUS_RING}`}>
              {t("buildOfTheWeekSponsor")} <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          )}
        </span>
      </div>

      {stackChips.length > 0 && (
        <div role="group" aria-label={t("stackLabel")} className={SCROLL_ROW}>
          {[null, ...stackChips].map((stack) => {
            const active = stackFilter === stack;
            return (
              <button
                key={stack ?? "all"}
                type="button"
                aria-pressed={active}
                onClick={() => setStackFilter(active ? null : stack)}
                className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-lg border px-3 text-[13px] font-semibold transition-colors md:min-h-8 md:text-xs ${
                  active
                    ? "border-[var(--accent-mid)] bg-[var(--accent-dim)] text-[var(--accent)]"
                    : "border-white/10 text-white/65 hover:border-white/25 hover:text-white"
                } ${FOCUS_RING}`}
              >
                {stack ?? t("filterStackAll")}
              </button>
            );
          })}
        </div>
      )}

      {launchesList}
    </div>
  );

  const needsLogin = !!error && audienceFilter === "following" && !currentUserId;
  const activityTab = loading ? <ActivitySkeletons count={6} /> : needsLogin ? (
    <Notice icon={UserPlus} title={t("followingLoginTitle")} body={t("followingLoginBody")}>
      <Link href="/login?next=%2Ffeed" className={PRIMARY_BUTTON}>{t("login")}</Link>
    </Notice>
  ) : error && activityGroups.length === 0 ? (
    <Notice icon={AlertCircle} title={t("activityLoadError")} alert>{retryButton}</Notice>
  ) : activityGroups.length === 0 ? (
    <Notice
      icon={ActivityIcon}
      title={t(audienceFilter === "following" ? "activityEmptyFollowingTitle" : "activityEmptyTitle")}
      body={t(audienceFilter === "following" ? "activityEmptyFollowingBody" : "activityEmptyBody")}
    >
      <Link href="/explore" className={SECONDARY_BUTTON}>{t("exploreBuilders")}</Link>
    </Notice>
  ) : (
    <div className="space-y-2.5">
      <ul className="space-y-2.5">
        {activityGroups.map((group) => <ActivityCard key={group[0].id} group={group} />)}
      </ul>
      {loadingMore && <ActivitySkeletons count={3} />}
      {error && (
        <div className="flex flex-col items-center gap-3 py-4">
          <p role="alert" className="text-sm text-white/75">{t("activityLoadError")}</p>
          {retryButton}
        </div>
      )}
      <div id="feed-end-marker" className="flex h-16 items-center justify-center">
        {page >= totalPages && <span className="text-xs text-white/60">{t("endOfActivity")}</span>}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen font-display" style={{ background: PAGE_BACKGROUND }}>
      <DiscoveryHeader currentUserId={currentUserId} />
      <main className={`${PAGE_SHELL} pb-24 pt-8 md:pt-10`}>
        <header className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <div className="min-w-0 max-w-2xl">
            <p className="section-label !mb-2">{t("sectionLabel")}</p>
            <h1 className="text-balance text-3xl font-extrabold tracking-tighter sm:text-4xl">{t("title")}</h1>
            <p className="mt-3 text-pretty text-sm leading-relaxed text-[var(--text-dim)]">{t("subtitle")}</p>
          </div>
          <Link href={SUBMIT_BUILD_HREF} className={`${PRIMARY_BUTTON} max-sm:w-full`}>
            <Rocket size={16} aria-hidden /> {t("submitBuild")}
          </Link>
        </header>

        <div className={`${STICKY_TOOLBAR} flex flex-col gap-2 md:flex-row md:items-center md:justify-between`}>
          <Segmented
            stretch
            label={t("tabsLabel")}
            value={tab}
            onChange={setTab}
            options={[
              { value: "launches", label: t("tabLaunchesShort") },
              { value: "activity", label: t("tabActivity") },
            ]}
          />
          {tab === "launches" ? (
            <Segmented
              stretch
              label={t("sortLabel")}
              value={launchSort}
              onChange={setLaunchSort}
              options={[
                { value: "trending", label: t("filterTrending") },
                { value: "top", label: t("filterTop") },
                { value: "new", label: t("filterNew") },
              ]}
            />
          ) : (
            <Segmented
              stretch
              label={t("audienceLabel")}
              value={audienceFilter}
              onChange={setAudienceFilter}
              options={[
                { value: "all", label: t("filterAll") },
                { value: "following", label: t("filterFollowing") },
              ]}
            />
          )}
        </div>

        <div className="flex flex-col gap-8 pt-5 lg:flex-row lg:items-start lg:gap-6">
          <div className="w-full min-w-0 flex-1">{tab === "launches" ? launchesTab : activityTab}</div>
          <DiscoveryRail
            currentUserId={currentUserId}
            canSubmit={!slotUsed}
            weekLaunches={launches.map((l) => ({ id: l.id, userId: l.userId, title: l.title, link: l.link, faviconUrl: l.faviconUrl, upvoteCount: l.upvoteCount, featured: l.featured }))}
          />
        </div>
      </main>
    </div>
  );
}

/** Full-page skeleton that mirrors the real /feed layout (header, toolbar and
 *  rail) so the loading state fills the screen instead of a spinner on black. */
function FeedSkeleton() {
  return (
    <div className="min-h-screen font-display" style={{ background: PAGE_BACKGROUND }}>
      <div className="h-[81px] border-b border-[var(--border)]" />
      <div className={`${PAGE_SHELL} pb-24 pt-8 md:pt-10`}>
        <div className="mb-6 space-y-3">
          <HuevSkeleton className="h-3 w-24 rounded" />
          <HuevSkeleton className="h-9 w-80 max-w-full rounded" />
          <HuevSkeleton soft className="h-4 w-[28rem] max-w-full rounded" />
        </div>
        <HuevSkeleton soft className="mb-8 h-[46px] w-full rounded-xl" />
        <LaunchSkeletons />
      </div>
    </div>
  );
}

export default function FeedPageClient(props: FeedPageProps) {
  return (
    <Suspense fallback={<FeedSkeleton />}>
      <FeedContent {...props} />
    </Suspense>
  );
}
