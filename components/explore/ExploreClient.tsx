"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Loader2, Search, SearchX, Sparkles, WifiOff, X } from "lucide-react";

import { BuilderCard, BuilderCardSkeleton, type ExploreProfile } from "@/components/explore/BuilderCard";
import { ScoreInfoModal } from "@/components/social/ScoreInfoModal";
import { FOCUS_RING, SCROLL_ROW, SECONDARY_BUTTON, STICKY_TOOLBAR } from "@/components/ui/classes";
import { Segmented } from "@/components/ui/Segmented";
import { Select, type SelectOption } from "@/components/ui/Select";
import { CONTINENTS, CONTINENT_LABELS, countriesByContinent, countryName, flagEmoji, type Continent } from "@/lib/countries";
import {
  getInitialExploreGender,
  getInitialExploreSearch,
  getUpdatedExploreGenderUrl,
  getUpdatedExploreSearchUrl,
} from "@/lib/explore-search";
import { normalizeGender, type Gender } from "@/lib/gender";

const SORTS = [
  { value: "score", key: "sortScore" },
  { value: "created_at", key: "sortNew" },
  { value: "updated_at", key: "sortRecent" },
  { value: "followers", key: "sortPopular" },
  { value: "nominations", key: "sortVoted" },
  { value: "endorsements", key: "sortRecommended" },
] as const;

const STORAGE = {
  search: "huevsite_explore_search",
  sort: "huevsite_explore_sort",
  gender: "huevsite_explore_gender",
  continent: "huevsite_explore_continent",
  country: "huevsite_explore_country",
  lastActivity: "huevsite_explore_last_activity",
};
const FILTERS_TTL_MS = 20 * 60 * 1000;

/** Los filtros de la última visita, si fue hace menos de 20 minutos. */
function readStoredFilters(): Partial<Record<keyof typeof STORAGE, string>> {
  const lastActivity = Number(localStorage.getItem(STORAGE.lastActivity));
  if (lastActivity && Date.now() - lastActivity > FILTERS_TTL_MS) {
    Object.values(STORAGE).forEach((key) => localStorage.removeItem(key));
    sessionStorage.removeItem("huevsite_explore_list");
    return {};
  }
  return Object.fromEntries(Object.entries(STORAGE).map(([name, key]) => [name, localStorage.getItem(key) || ""]));
}

const CONTINENT_PREFIX = "continent:";
const CONTROL = `rounded-xl border border-white/10 bg-white/[0.03] text-white transition-colors hover:border-white/25 ${FOCUS_RING}`;

export function ExploreClient({ initialTotal }: { initialTotal: number }) {
  const t = useTranslations("explore");
  const locale = useLocale();
  const params = useSearchParams();
  const urlSearch = params.get("q");
  const urlGender = params.get("gender");

  const [search, setSearch] = useState(urlSearch ?? "");
  const [sort, setSort] = useState<string>("score");
  const [gender, setGender] = useState<Gender | null>(normalizeGender(urlGender));
  // Un país le gana a un continente; nunca hay dos lugares a la vez.
  const [country, setCountry] = useState("");
  const [continent, setContinent] = useState("");

  const [profiles, setProfiles] = useState<ExploreProfile[]>([]);
  const [total, setTotal] = useState<number>(initialTotal);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [loadError, setLoadError] = useState<"initial" | "more" | null>(null);
  const [genderUnavailable, setGenderUnavailable] = useState(false);
  // One controller per query. Load more and the initial retry share its signal;
  // a newer query aborts it so a late response cannot overwrite the new results.
  const querySignal = useRef<AbortSignal | null>(null);
  const [isScoreInfoOpen, setIsScoreInfoOpen] = useState(false);
  const scoreOpenerRef = useRef<HTMLButtonElement>(null);

  // What the URL last said, so our own replaceState is not read back as a navigation.
  const lastUrl = useRef({ search: urlSearch, gender: urlGender });
  // Filters the user has not touched since arriving: the URL is only rewritten after a change.
  const untouched = useRef({ search, gender });
  const restored = useRef(false);

  // Runs before the save effect below, and after hydration so the first render matches the server.
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const stored = readStoredFilters();
    const nextSearch = getInitialExploreSearch(urlSearch ?? undefined, () => stored.search ?? null);
    const nextGender = getInitialExploreGender(urlGender ?? undefined, () => stored.gender ?? null);
    untouched.current = { search: nextSearch, gender: nextGender };
    setSearch(nextSearch);
    setGender(nextGender);
    if (SORTS.some((option) => option.value === stored.sort)) setSort(stored.sort!);
    setCountry(stored.country ?? "");
    setContinent(stored.continent ?? "");
  }, []);

  useEffect(() => {
    if (lastUrl.current.search !== urlSearch && urlSearch !== null) setSearch(urlSearch);
    if (lastUrl.current.gender !== urlGender) setGender(normalizeGender(urlGender));
    lastUrl.current = { search: urlSearch, gender: urlGender };
  }, [urlSearch, urlGender]);

  useEffect(() => {
    // Clear the "from explore" flag on mount so navigation doesn't stick
    sessionStorage.removeItem("huevsite_from_explore");

    localStorage.setItem(STORAGE.search, search);
    localStorage.setItem(STORAGE.sort, sort);
    localStorage.setItem(STORAGE.gender, gender ?? "");
    localStorage.setItem(STORAGE.continent, continent);
    localStorage.setItem(STORAGE.country, country);
    localStorage.setItem(STORAGE.lastActivity, Date.now().toString());

    const controller = new AbortController();
    querySignal.current = controller.signal;
    setIsLoading(true);
    const timer = setTimeout(() => {
      if (controller.signal.aborted) return;
      syncUrl();
      loadProfiles(0, controller.signal);
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, sort, gender, continent, country]);

  // Store profile list for navigation context
  useEffect(() => {
    if (profiles.length > 0) {
      sessionStorage.setItem("huevsite_explore_list", JSON.stringify(profiles.map((p) => p.username)));
    }
  }, [profiles]);

  const syncUrl = () => {
    if (untouched.current.search === search && untouched.current.gender === gender) return;
    untouched.current = { search, gender };
    const withSearch = getUpdatedExploreSearchUrl(window.location.href, search);
    const withGender = getUpdatedExploreGenderUrl((withSearch ?? window.location).href, gender);
    const next = withGender ?? withSearch;
    if (!next) return;
    lastUrl.current = { search: next.searchParams.get("q"), gender: next.searchParams.get("gender") };
    window.history.replaceState(null, "", next);
  };

  const loadProfiles = async (pageToLoad: number, signal: AbortSignal) => {
    if (signal.aborted) return;
    const reset = pageToLoad === 0;
    setLoadError(null);
    if (reset) setIsLoading(true);
    else setIsFetchingMore(true);

    try {
      const query = new URLSearchParams({
        page: String(pageToLoad),
        limit: "24",
        sort,
        filter: sort,
        q: search,
        country,
        continent,
      });
      if (gender) query.set("gender", gender);
      const res = await fetch(`/api/explore?${query}`, { signal });
      if (!res.ok) throw new Error(`Explore API returned ${res.status}`);
      const data = await res.json();
      if (signal.aborted) return;
      const loaded: ExploreProfile[] = data.profiles || [];
      setProfiles((prev) => (reset ? loaded : [...prev, ...loaded]));
      if (typeof data.count === "number") setTotal(data.count);
      setGenderUnavailable(data.genderUnavailable === true);
      setHasMore(data.hasMore);
      setPage(pageToLoad);
    } catch (e) {
      if (!signal.aborted) {
        console.error("Error fetching explore profiles:", e);
        setLoadError(reset ? "initial" : "more");
      }
    } finally {
      if (!signal.aborted) {
        setIsLoading(false);
        setIsFetchingMore(false);
      }
    }
  };

  const retryInitialLoad = () => {
    const signal = querySignal.current;
    if (!signal || signal.aborted) return;
    loadProfiles(0, signal);
  };

  const handleLoadMore = () => {
    const signal = querySignal.current;
    if (!signal || signal.aborted || isLoading || isFetchingMore || !hasMore) return;
    loadProfiles(page + 1, signal);
  };

  const placeOptions = useMemo<SelectOption[]>(() => {
    const grouped = countriesByContinent(locale);
    const lang = locale === "en" ? "en" : "es";
    return [
      { value: "", label: t("allPlaces") },
      ...CONTINENTS.flatMap((code) => {
        const group = CONTINENT_LABELS[code][lang];
        return [
          { value: `${CONTINENT_PREFIX}${code}`, label: t("placeContinent", { continent: group }), group },
          ...grouped[code].map((c) => ({ value: c.code, label: c.name, icon: flagEmoji(c.code), group })),
        ];
      }),
    ];
  }, [locale, t]);

  const choosePlace = (value: string) => {
    const isContinent = value.startsWith(CONTINENT_PREFIX);
    setContinent(isContinent ? value.slice(CONTINENT_PREFIX.length) : "");
    setCountry(isContinent ? "" : value);
  };

  const activeGender = genderUnavailable ? null : gender;
  const chips = [
    search.trim() && { id: "search", label: `“${search.trim()}”`, clear: () => setSearch("") },
    activeGender && {
      id: "gender",
      label: t(activeGender === "male" ? "genderMale" : "genderFemale"),
      clear: () => setGender(null),
    },
    country && { id: "country", label: `${flagEmoji(country)} ${countryName(country, locale)}`, clear: () => setCountry("") },
    continent && {
      id: "continent",
      label: CONTINENT_LABELS[continent as Continent]?.[locale === "en" ? "en" : "es"] ?? continent,
      clear: () => setContinent(""),
    },
  ].filter((chip): chip is { id: string; label: string; clear: () => void } => !!chip);

  const clearFilters = () => {
    setSearch("");
    setGender(null);
    setCountry("");
    setContinent("");
  };

  const clearButton = (
    <button
      type="button"
      onClick={clearFilters}
      className={`inline-flex min-h-11 items-center rounded-lg px-2 text-[13px] font-bold text-[var(--accent)] underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current md:min-h-9 ${FOCUS_RING}`}
    >
      {t("clearFilters")}
    </button>
  );

  return (
    <div className="font-display">
      <div className={`${STICKY_TOOLBAR} flex flex-col gap-2 lg:flex-row lg:items-center`}>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="group relative min-w-0 flex-1">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 transition-colors group-focus-within:text-[var(--accent)]" />
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              aria-label={t("searchPlaceholder")}
              placeholder={t("searchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`h-[46px] w-full text-ellipsis pl-10 pr-12 text-base placeholder:text-white/50 md:text-sm ${CONTROL}`}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label={t("clearSearch")}
                className={`absolute right-0.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-lg text-white/60 transition-colors hover:text-white ${FOCUS_RING}`}
              >
                <X size={16} aria-hidden />
              </button>
            )}
          </div>
          <button
            ref={scoreOpenerRef}
            type="button"
            onClick={() => setIsScoreInfoOpen(true)}
            title={t("scoreTooltipSub")}
            className={`inline-flex h-[46px] min-w-[46px] shrink-0 items-center justify-center gap-2 px-3 text-[13px] font-bold ${CONTROL}`}
          >
            <Sparkles size={16} aria-hidden className="text-[var(--accent)]" />
            <span className="sr-only sm:not-sr-only">{t("scoreSystem")}</span>
          </button>
        </div>

        <div role="group" aria-label={t("filtersLabel")} className={`${SCROLL_ROW} lg:flex-nowrap`}>
          <Segmented
            label={t("genderLabel")}
            value={activeGender ?? "all"}
            onChange={(value) => setGender(normalizeGender(value))}
            disabled={genderUnavailable}
            options={[
              { value: "all", label: t("genderAll") },
              { value: "male", label: t("genderMale") },
              { value: "female", label: t("genderFemale") },
            ]}
          />
          <Select
            options={placeOptions}
            value={continent ? `${CONTINENT_PREFIX}${continent}` : country}
            onChange={choosePlace}
            searchable
            searchPlaceholder={t("placeSearch")}
            emptyLabel={t("placeEmpty")}
            ariaLabel={t("placeLabel")}
            minPanelWidth={280}
            className={`h-[54px] max-w-[200px] shrink-0 whitespace-nowrap px-3.5 text-[13px] font-bold md:h-[46px] ${CONTROL}`}
          />
          <Select
            options={SORTS.map((option) => ({ value: option.value, label: t(option.key) }))}
            value={sort}
            onChange={setSort}
            ariaLabel={t("sortBy")}
            minPanelWidth={220}
            className={`h-[54px] shrink-0 whitespace-nowrap px-3.5 text-[13px] font-bold md:h-[46px] ${CONTROL}`}
          />
        </div>
      </div>

      <div className="flex min-h-[60px] flex-wrap items-center gap-2 py-2">
        <p role="status" className="mr-2 text-[13px] font-semibold tabular-nums text-white/65">
          {loadError === "initial" ? "" : isLoading && profiles.length === 0 ? t("loading") : t("results", { count: total })}
        </p>
        {chips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={chip.clear}
            aria-label={t("removeFilter", { filter: chip.label })}
            className={`inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border border-[var(--accent-mid)] bg-[var(--accent-dim)] pl-3 pr-2 text-[13px] font-bold text-[var(--accent)] transition-colors hover:border-[var(--accent)] md:min-h-9 ${FOCUS_RING}`}
          >
            <span className="truncate">{chip.label}</span>
            <X size={14} aria-hidden className="shrink-0" />
          </button>
        ))}
        {chips.length > 0 && clearButton}
      </div>

      {genderUnavailable && (
        <p role="status" className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-pretty text-sm text-white/75">
          {t("genderUnavailable")}
        </p>
      )}

      <ScoreInfoModal isOpen={isScoreInfoOpen} onClose={() => setIsScoreInfoOpen(false)} returnFocusRef={scoreOpenerRef} />

      {isLoading && profiles.length === 0 ? (
        <div aria-busy="true" className={GRID}>
          {Array.from({ length: 12 }, (_, i) => <BuilderCardSkeleton key={i} />)}
        </div>
      ) : loadError === "initial" ? (
        <div className={NOTICE}>
          <WifiOff size={24} aria-hidden className="text-white/50" />
          <p role="alert" className="text-balance text-base font-bold text-white">{t("loadError")}</p>
          <button type="button" onClick={retryInitialLoad} className={SECONDARY_BUTTON}>{t("retry")}</button>
        </div>
      ) : profiles.length === 0 ? (
        <div className={NOTICE}>
          <SearchX size={24} aria-hidden className="text-white/50" />
          <div>
            {chips.length > 0 && <p className="text-balance text-base font-bold text-white">{t("emptyTitle")}</p>}
            <p className="mt-1 text-pretty text-sm text-white/65">{t("emptySearch")}</p>
          </div>
          {chips.length > 0 && (
            <button type="button" onClick={clearFilters} className={SECONDARY_BUTTON}>{t("clearFilters")}</button>
          )}
        </div>
      ) : (
        <>
          <ul aria-busy={isLoading} className={`${GRID} transition-opacity ${isLoading ? "opacity-50" : ""}`}>
            {profiles.map((profile) => (
              <li key={profile.id} className="min-w-0"><BuilderCard profile={profile} /></li>
            ))}
          </ul>

          {hasMore && (
            <div className="mt-8 flex flex-col items-center gap-3">
              {loadError === "more" && (
                <p role="alert" className="text-center text-sm text-white/75">{t("loadMoreError")}</p>
              )}
              <button type="button" onClick={handleLoadMore} disabled={isFetchingMore} className={SECONDARY_BUTTON}>
                {isFetchingMore ? (
                  <><Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" /> {t("loading")}</>
                ) : (
                  t(loadError === "more" ? "retry" : "loadMore")
                )}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const GRID = "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";
const NOTICE =
  "flex flex-col items-center gap-4 rounded-2xl border border-dashed border-white/15 px-6 py-16 text-center";
