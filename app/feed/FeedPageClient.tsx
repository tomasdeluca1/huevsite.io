"use client";

import { useEffect, useState, useRef, Suspense, useMemo, type CSSProperties, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Activity as ActivityIcon, AlertCircle, ArrowUpRight, CalendarClock, Rocket, SlidersHorizontal, UserPlus, type LucideIcon } from "lucide-react";
import { formatLaunchDate, type WeeklyQuota } from "@/lib/launch-limit";
import type { BuildWinnerItem } from "@/lib/build-winner-service";
import type { LaunchFeedItem } from "@/lib/launch-service";
import { parseLaunchShareParams } from "@/lib/launch-share";
import { parseLaunchSort, type LaunchSort } from "@/lib/launch-sort";
import { SCHEDULE_BUILD_HREF, SUBMIT_BUILD_HREF } from "@/lib/launch-submission";
import { currentLaunchWeek, hasLaunchWeekStarted, weekLabel } from "@/lib/launch-week";
import { ActivityCard, type Activity } from "@/components/discovery/ActivityCard";
import { DiscoveryLink } from "@/components/discovery/DiscoveryLink";
import { DiscoveryRail } from "@/components/discovery/DiscoveryRail";
import { DiscoveryHeader } from "@/components/discovery/DiscoveryHeader";
import { BuildOfTheWeek } from "@/components/discovery/BuildOfTheWeek";
import { LaunchCard } from "@/components/discovery/LaunchCard";
import { CARD, FOCUS_RING, PAGE_SHELL, PRIMARY_BUTTON, SCROLL_ROW, SECONDARY_BUTTON, STICKY_TOOLBAR } from "@/components/ui/classes";
import { Segmented } from "@/components/ui/Segmented";
import { Select } from "@/components/ui/Select";
import { sponsorUrl, weeklySponsorHref, type Sponsor } from "@/lib/sponsor";
import { HuevSkeleton } from "@/components/ui/HuevLoader";

const PAGE_STYLE = {
  background: "radial-gradient(circle at 50% 0%, rgba(200,255,0,0.06), transparent 720px), var(--bg)",
  // El alto de DiscoveryHeader en desktop. La barra de tabs y la lateral se pegan debajo.
  "--header-h": "87px",
} as CSSProperties;

/** STICKY_TOOLBAR dentro de la columna de la lista: en desktop llega hasta la barra lateral. */
const TOOLBAR = `${STICKY_TOOLBAR} flex flex-wrap items-center gap-2 lg:top-[var(--header-h)] lg:-mr-6 lg:pr-6`;
const TOOLBAR_CONTROL = `h-[46px] min-w-0 flex-1 whitespace-nowrap rounded-xl border border-white/10 bg-white/[0.03] px-3.5 text-[13px] font-bold tabular-nums text-white transition-colors hover:border-white/25 active:bg-white/[0.06] md:max-w-[220px] md:flex-none lg:max-xl:max-w-[150px] ${FOCUS_RING}`;
const TEXT_LINK = `inline-flex min-h-11 items-center gap-1 rounded-lg font-bold text-white underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-white md:min-h-8 ${FOCUS_RING}`;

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

/** Las semanas que devuelve GET /api/launches: la que se ve, el historial y la próxima. */
interface WeekInfo {
  week: string;
  currentWeek: string;
  weeks: { week: string; count: number }[];
  nextWeek: { startsAt: string; scheduledCount: number } | null;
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
  // it up so shared links land on the product itself, in whatever week it ran.
  // ?week=YYYY-Wxx opens that week; without either, the current one.
  const { launchId: sharedLaunchId, week: urlWeek } = parseLaunchShareParams(
    searchParams.get("launch"),
    searchParams.get("week")
  );
  // The week chosen here wins until the URL catches up with it (see chooseWeek).
  const [pickedWeek, setPickedWeek] = useState<string | null>(null);
  const [weekInfo, setWeekInfo] = useState<WeekInfo | null>(null);
  const [launchSort, setLaunchSort] = useState<LaunchSort>(parseLaunchSort(searchParams.get("sort")));
  const [launchLoadError, setLaunchLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [votedIds, setVotedIds] = useState<string[]>([]);
  const [sponsor, setSponsor] = useState<Sponsor | null>(null);
  const [weeklyQuota, setWeeklyQuota] = useState<WeeklyQuota | null>(null);
  const [nextWeekQuota, setNextWeekQuota] = useState<WeeklyQuota | null>(null);
  const [stackFilter, setStackFilter] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const highlightDone = useRef(false);
  const pendingVotes = useRef(new Set<string>());
  const supabase = createClient();

  const wantedWeek = pickedWeek ?? urlWeek;
  const requestedWeek = wantedWeek && hasLaunchWeekStarted(wantedWeek) ? wantedWeek : currentLaunchWeek();
  const openingShared = !!sharedLaunchId && !pickedWeek;
  const launchesQuery = new URLSearchParams({
    sort: launchSort,
    ...(requestedWeek !== currentLaunchWeek() ? { week: requestedWeek } : {}),
    ...(openingShared ? { launch: sharedLaunchId } : {}),
  }).toString();

  useEffect(() => setPickedWeek(null), [searchParams]);

  const chooseWeek = (week: string) => {
    setPickedWeek(week);
    setStackFilter(null);
    window.history.pushState(null, "", week === currentLaunchWeek() ? "/feed" : `/feed?week=${week}`);
  };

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
          const response = await fetch(`/api/launches?${launchesQuery}`, { signal });
          if (!response.ok) throw new Error(`Launches request failed: ${response.status}`);
          const data = await response.json();
          if (signal.aborted) return;
          if (!Array.isArray(data.launches)) throw new Error("Invalid launches response");
          setLaunches(data.launches);
          setVotedIds(data.votedIds ?? []);
          setSponsor(data.sponsor ?? null);
          setWeeklyQuota(data.weeklyQuota ?? null);
          setNextWeekQuota(data.nextWeekQuota ?? null);
          const currentWeek = data.currentWeek ?? currentLaunchWeek();
          setWeekInfo({ week: data.week ?? currentWeek, currentWeek, weeks: data.weeks ?? [], nextWeek: data.nextWeek ?? null });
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
  }, [tab, page, audienceFilter, supabase, launchesQuery, retry]);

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

  const currentWeek = weekInfo?.currentWeek ?? currentLaunchWeek();
  // The server decides the week of a shared launch; any other one is known up front.
  const week = openingShared ? weekInfo?.week ?? currentWeek : requestedWeek;
  const isCurrentWeek = week === currentWeek;
  const previousWeek = weekInfo?.weeks.find((item) => item.week !== currentWeek)?.week;
  const weekCounts = new Map(weekInfo?.weeks.map((item) => [item.week, item.count]));
  const weekOptions = Array.from(new Set([currentWeek, week, ...Array.from(weekCounts.keys())]))
    .sort((a, b) => (a < b ? 1 : -1))
    .map((value) => ({
      value,
      label: value === currentWeek
        ? t("weekCurrent")
        : t("weekOption", { range: weekLabel(value, locale), count: weekCounts.get(value) ?? 0 }),
    }));
  const canSchedule = !nextWeekQuota?.blockedBy;
  const sortOptions: { value: LaunchSort; label: string }[] = [
    { value: "trending", label: t("filterTrending") },
    { value: "top", label: t("filterTop") },
    { value: "new", label: t("filterNew") },
  ];
  // El nombre accesible incluye lo elegido: solo con el rótulo no se oiría.
  const named = (label: string, options: { value: string; label: string }[], value: string) =>
    `${label}: ${options.find((option) => option.value === value)?.label}`;

  const retryButton = (
    <button type="button" onClick={() => setRetry((attempt) => attempt + 1)} className={SECONDARY_BUTTON}>
      {t("retry")}
    </button>
  );

  const launchesList = loading ? <LaunchSkeletons /> : launchLoadError ? (
    <Notice icon={AlertCircle} title={t("launchesLoadError")} alert>{retryButton}</Notice>
  ) : shownLaunches.length === 0 ? (
    isCurrentWeek ? (
      <Notice icon={Rocket} title={t("launchesEmptyTitle")} body={t("launchesEmptyBody")}>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href={SUBMIT_BUILD_HREF} className={PRIMARY_BUTTON}>{t("submitBuild")}</Link>
          {previousWeek && (
            <button type="button" onClick={() => chooseWeek(previousWeek)} className={SECONDARY_BUTTON}>{t("weekSeePrevious")}</button>
          )}
        </div>
      </Notice>
    ) : (
      <Notice icon={Rocket} title={t("weekPastEmpty")}>
        <button type="button" onClick={() => chooseWeek(currentWeek)} className={SECONDARY_BUTTON}>{t("weekBack")}</button>
      </Notice>
    )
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

  const nextWeek = isCurrentWeek ? weekInfo?.nextWeek : null;
  const slotMessage =
    nextWeekQuota?.blockedBy === "weekly_limit"
      ? t("scheduledYours", { date: formatLaunchDate(nextWeekQuota.startsAt, locale) })
      : weeklyQuota?.nextAvailableAt
        ? t(weeklyQuota.blockedBy === "monthly_limit" ? "monthlySlotUsed" : "weeklySlotUsed", { date: formatLaunchDate(weeklyQuota.nextAvailableAt, locale) })
        : null;
  // Lo que acompaña a la lista sin competirle: la próxima semana (cuántos hay
  // agendados, sin adelantar quiénes son), la regla y los ganadores.
  const launchesFooter = (
    <div className="space-y-3 border-t border-[var(--border)] pt-5 text-[13px] leading-relaxed text-white/65 md:space-y-1">
      {nextWeek && (
        <div className="flex flex-wrap items-center gap-x-4">
          <p className="flex min-w-0 items-start gap-2 text-pretty tabular-nums">
            <CalendarClock size={15} className="mt-[3px] shrink-0" aria-hidden />
            <span>
              {slotMessage}{" "}
              {nextWeek.scheduledCount > 0
                ? t("scheduledCount", { count: nextWeek.scheduledCount })
                : !slotMessage && t("nextWeekStarts", { date: formatLaunchDate(nextWeek.startsAt, locale) })}
            </span>
          </p>
          {weeklyQuota?.blockedBy === "weekly_limit" && weeklyQuota.existingLaunchId && (
            <a href={`#launch-${weeklyQuota.existingLaunchId}`} className={TEXT_LINK}>{t("weeklySlotView")}</a>
          )}
          {canSchedule && <Link href={SCHEDULE_BUILD_HREF} className={TEXT_LINK}>{t("scheduleCta")}</Link>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4">
        <p className="min-w-0 text-pretty">{t("buildOfTheWeek")}. {t("buildOfTheWeekRule")}</p>
        <Link href="/builders-de-la-semana?tab=builds" className={TEXT_LINK}>{t("buildOfTheWeekWinners")}</Link>
        <Link href="/feed/sponsor" className={TEXT_LINK}>{t("buildOfTheWeekSponsor")}</Link>
      </div>
    </div>
  );

  const launchesTab = (
    <div className="space-y-4">
      {!isCurrentWeek && (
        <p className="flex flex-wrap items-center gap-x-4 text-[13px] tabular-nums text-white/65">
          {t("weekPastNote", { range: weekLabel(week, locale) })}
          <button type="button" onClick={() => chooseWeek(currentWeek)} className={TEXT_LINK}>{t("weekBack")}</button>
        </p>
      )}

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

      {launchesList}

      {launchesFooter}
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
      <DiscoveryLink section="explore" variant="ghost" />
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

  const toolbar = (
    <div className={TOOLBAR}>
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
        <div className="flex w-full min-w-0 items-center gap-2 md:ml-auto md:w-auto">
          {stackChips.length > 0 && (
            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls={filtersOpen ? "stack-filters" : undefined}
              onClick={() => setFiltersOpen((open) => !open)}
              className={`inline-flex h-[46px] min-w-[46px] shrink-0 items-center justify-center gap-2 rounded-xl border px-3 text-[13px] font-bold transition-colors active:bg-white/[0.06] ${
                stackFilter
                  ? "border-[var(--accent-mid)] bg-[var(--accent-dim)] text-[var(--accent)]"
                  : "border-white/10 bg-white/[0.03] text-white/80 hover:border-white/25 hover:text-white"
              } ${FOCUS_RING}`}
            >
              <SlidersHorizontal size={15} aria-hidden />
              <span className="max-md:sr-only lg:max-xl:sr-only">{t("filters")}{stackFilter && `: ${stackFilter}`}</span>
            </button>
          )}
          <Select
            options={weekOptions}
            value={week}
            onChange={chooseWeek}
            ariaLabel={named(t("weekSelectLabel"), weekOptions, week)}
            minPanelWidth={260}
            className={TOOLBAR_CONTROL}
          />
          <Select
            options={sortOptions}
            value={launchSort}
            onChange={(value) => setLaunchSort(parseLaunchSort(value))}
            ariaLabel={named(t("sortLabel"), sortOptions, launchSort)}
            minPanelWidth={180}
            className={TOOLBAR_CONTROL}
          />
        </div>
      ) : (
        <Segmented
          stretch
          label={t("audienceLabel")}
          value={audienceFilter}
          onChange={setAudienceFilter}
          className="md:ml-auto"
          options={[
            { value: "all", label: t("filterAll") },
            { value: "following", label: t("filterFollowing") },
          ]}
        />
      )}
      {tab === "launches" && filtersOpen && stackChips.length > 0 && (
        <div id="stack-filters" className="w-full min-w-0">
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
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen font-display" style={PAGE_STYLE}>
      <DiscoveryHeader currentUserId={currentUserId} pinned />
      <main className={`page-enter ${PAGE_SHELL} lg:flex lg:items-start`}>
        <div className="min-w-0 flex-1 pb-12 pt-8 lg:pb-24 lg:pr-6">
          <header className="mb-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
            <div className="min-w-0">
              <h1 className="text-balance text-3xl font-extrabold tracking-tighter">{t("title")}</h1>
              <p className="mt-2 text-pretty text-sm leading-relaxed text-[var(--text-dim)]">{t("subtitle")}</p>
            </div>
            <Link href={SUBMIT_BUILD_HREF} className={`${PRIMARY_BUTTON} max-sm:w-full`}>
              <Rocket size={16} aria-hidden /> {t("submitBuild")}
            </Link>
          </header>
          {toolbar}
          <div className="pt-5">{tab === "launches" ? launchesTab : activityTab}</div>
        </div>
        <DiscoveryRail
          currentUserId={currentUserId}
          buildWinner={buildWinner}
          weekLaunches={!isCurrentWeek ? undefined : launches.map((l) => ({ id: l.id, userId: l.userId, title: l.title, link: l.link, faviconUrl: l.faviconUrl, upvoteCount: l.upvoteCount, featured: l.featured }))}
        />
      </main>
    </div>
  );
}

/** Full-page skeleton that mirrors the real /feed layout (header, toolbar and
 *  rail) so the loading state fills the screen instead of a spinner on black. */
function FeedSkeleton() {
  return (
    <div className="min-h-screen font-display" style={PAGE_STYLE}>
      <div className="h-[151px] border-b border-[var(--border)] md:h-[95px] lg:h-[var(--header-h)]" />
      <div className={`${PAGE_SHELL} lg:flex`}>
        <div className="min-w-0 flex-1 pb-24 pt-8 lg:pr-6">
          <div className="mb-4 space-y-3">
            <HuevSkeleton className="h-9 w-80 max-w-full rounded" />
            <HuevSkeleton soft className="h-4 w-[28rem] max-w-full rounded" />
          </div>
          <HuevSkeleton soft className="mb-8 mt-7 h-[46px] w-full rounded-xl" />
          <LaunchSkeletons />
        </div>
        <div className="hidden w-[344px] shrink-0 border-l border-[var(--border)] lg:block lg:min-h-[calc(100dvh-var(--header-h))]" />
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
