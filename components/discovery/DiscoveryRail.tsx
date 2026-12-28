"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ChevronUp, Rocket, Share2, Zap } from "lucide-react";
import { BuilderAvatar } from "@/components/discovery/BuilderAvatar";
import { ProductFavicon } from "@/components/discovery/ProductFavicon";
import { ShareMenu } from "@/components/share/ShareMenu";
import { FOCUS_RING, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/ui/classes";
import { Segmented } from "@/components/ui/Segmented";
import { SUBMIT_BUILD_HREF } from "@/lib/launch-submission";
import { buildBoostCheckoutUrl } from "@/lib/lemon-checkout-url";
import { launchShareUrl } from "@/lib/share-utils";
import { trackEvent } from "@/lib/track";
import { HuevSkeleton } from "@/components/ui/HuevLoader";

interface RailBuilder { username: string; name: string; image: string | null }

interface SidebarData {
  winner: RailBuilder | null;
  topBuilders: (RailBuilder & { score: number })[];
  pulse: { activeThisWeek: number; newProjects: number; endorsements: number };
  weekTopLaunches: { title: string; username: string; upvoteCount: number }[];
  topCommits: {
    year: (RailBuilder & { commits: number })[];
    month: (RailBuilder & { commits: number })[];
  };
  latestPosts: { slug: string; title: string }[];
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

const ROW = `flex min-h-11 min-w-0 items-center gap-2.5 rounded-lg text-[13px] text-white/75 transition-colors hover:text-white lg:min-h-9 ${FOCUS_RING}`;
const MORE = `mt-1 inline-flex min-h-11 items-center rounded-lg text-[13px] font-bold text-[var(--accent)] underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current lg:min-h-8 ${FOCUS_RING}`;

function Widget({ title, action, accent, children }: { title: string; action?: ReactNode; accent?: boolean; children: ReactNode }) {
  return (
    <section className={`rounded-2xl border p-4 ${accent ? "border-[var(--accent-mid)] bg-[var(--surface)]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-extrabold tracking-tight text-white">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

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

export function DiscoveryRail({
  currentUserId,
  weekLaunches,
  canSubmit = true,
}: {
  currentUserId?: string | null;
  weekLaunches?: RailWeekLaunch[];
  /** false si ya usó su lugar de esta semana y el de la próxima. */
  canSubmit?: boolean;
}) {
  const t = useTranslations("discovery");
  const [data, setData] = useState<SidebarData | null>(null);
  const [failed, setFailed] = useState(false);
  const [commitsRange, setCommitsRange] = useState<"year" | "month">("year");

  useEffect(() => {
    let alive = true;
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
  }, []);

  const myIdx =
    weekLaunches && currentUserId ? weekLaunches.findIndex((l) => l.userId === currentUserId) : -1;
  const myLaunch = myIdx >= 0 ? weekLaunches![myIdx] : null;
  const boostUrl = myLaunch && !myLaunch.featured ? buildBoostCheckoutUrl(myLaunch.id, currentUserId) : null;
  const onFeed = usePathname() === "/feed";

  return (
    <aside className="custom-scrollbar flex w-full min-w-0 flex-col gap-3 lg:sticky lg:top-[88px] lg:max-h-[calc(100dvh-104px)] lg:w-[320px] lg:shrink-0 lg:self-start lg:overflow-y-auto lg:overscroll-contain">
      <Widget title={t("railYourLaunchLabel")} accent>
        {myLaunch ? (
          <>
            <div className="flex min-w-0 items-center gap-3">
              <ProductFavicon title={myLaunch.title || ""} link={myLaunch.link} faviconUrl={myLaunch.faviconUrl} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">{t("railYourRank", { rank: myIdx + 1 })}</p>
                <p className="mt-0.5 flex items-center gap-1 text-xs tabular-nums text-white/65">
                  <ChevronUp size={13} aria-hidden /> {myLaunch.upvoteCount} · {t("railShareNudge")}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-2">
              <ShareMenu
                url={launchShareUrl(myLaunch.id)}
                title={myLaunch.title || "Builders Hunt"}
                text={t("railShareText", { title: myLaunch.title || t("railYourLaunchLabel") })}
                label={t("railShareCta")}
                onShare={(channel) => trackEvent("launch_share_click", { launchId: myLaunch.id, source: "rail", channel })}
                className={`${canSubmit ? SECONDARY_BUTTON : PRIMARY_BUTTON} w-full !px-3 !text-[13px]`}
              >
                <Share2 size={14} aria-hidden /> {t("railShareCta")}
              </ShareMenu>
              {canSubmit && (
                <Link href={SUBMIT_BUILD_HREF} className={`${PRIMARY_BUTTON} !px-3 !text-[13px]`}>
                  <Rocket size={14} aria-hidden /> {t("railLaunchAnother")}
                </Link>
              )}
              {/* Launch boost: one-off $12 to pin the launch as featured for 7 days.
                  Pro launches are auto-featured, so this only shows for
                  non-featured ones, and only when the Lemon product is wired. */}
              {boostUrl && (
                <a
                  href={boostUrl}
                  onClick={() => trackEvent("launch_boost_click", { launchId: myLaunch.id })}
                  className={`${SECONDARY_BUTTON} !px-3 !text-[13px]`}
                >
                  <Zap size={14} aria-hidden /> {t("railBoostCta")}
                </a>
              )}
            </div>
            {myLaunch.featured && (
              <p className="mt-3 flex items-center gap-1.5 text-xs font-bold text-[var(--accent)]">
                <Zap size={13} aria-hidden /> {t("railBoosted")}
              </p>
            )}
          </>
        ) : (
          <>
            <p className="mb-3 text-pretty text-[13px] text-white/70">{t(currentUserId && weekLaunches ? "railNotLaunched" : "railLoggedOut")}</p>
            <Link href={currentUserId ? SUBMIT_BUILD_HREF : "/login"} className={`${PRIMARY_BUTTON} w-full !px-3 !text-[13px]`}>
              {currentUserId && <Rocket size={14} aria-hidden />}
              {t(currentUserId ? "railLaunchCta" : "railCreateCta")}
            </Link>
          </>
        )}
      </Widget>

      {!data && !failed &&
        [0, 1, 2].map((i) => (
          <div key={i} aria-hidden className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <HuevSkeleton className="mb-3 h-3 w-24 rounded" />
            <HuevSkeleton soft className="h-10 w-full rounded" />
          </div>
        ))}

      {/* Builders Hunt: cross-promo, hidden on /feed */}
      {!onFeed && data && data.weekTopLaunches.length > 0 && (
        <Widget title={t("railWeekLaunchesLabel")}>
          <ol>
            {data.weekTopLaunches.map((l, i) => (
              <li key={i} className="flex min-h-8 items-center gap-2.5 text-[13px] text-white/75">
                <span className="w-3 shrink-0 text-xs tabular-nums text-white/60">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{l.title}</span>
                <span className="flex shrink-0 items-center gap-0.5 font-extrabold tabular-nums text-white"><ChevronUp size={13} aria-hidden />{l.upvoteCount}</span>
              </li>
            ))}
          </ol>
          <Link href="/feed" className={MORE}>{t("railWeekLaunchesMore")}</Link>
        </Widget>
      )}

      {data?.winner && (
        <Widget title={t("railWinnerLabel")}>
          <Link href={`/${data.winner.username}`} className={`${ROW} !min-h-12`}>
            <BuilderAvatar name={data.winner.name} image={data.winner.image} size={40} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-extrabold text-white">{data.winner.name}</span>
              <span className="block truncate text-xs text-white/60">@{data.winner.username}</span>
            </span>
          </Link>
          <Link href="/builders-de-la-semana" className={MORE}>{t("railWinnerHistory")}</Link>
        </Widget>
      )}

      {data && data.topBuilders.length > 0 && (
        <Widget title={t("railTopLabel")}>
          <RankedBuilders builders={data.topBuilders.map((b) => ({ ...b, value: b.score }))} />
          <Link href="/leaderboard" className={MORE}>{t("railTopMore")}</Link>
        </Widget>
      )}

      {data && (data.topCommits.year.length > 0 || data.topCommits.month.length > 0) && (
        <Widget title={t("railCommitsLabel")}>
          <Segmented
            label={t("railCommitsLabel")}
            value={commitsRange}
            onChange={setCommitsRange}
            className="mb-2"
            options={[
              { value: "year", label: t("railCommitsYear") },
              { value: "month", label: t("railCommitsMonth") },
            ]}
          />
          {data.topCommits[commitsRange].length === 0 ? (
            <p className="text-[13px] text-white/60">{t("railCommitsEmpty")}</p>
          ) : (
            <RankedBuilders builders={data.topCommits[commitsRange].map((b) => ({ ...b, value: b.commits }))} />
          )}
          <Link href="/leaderboard" className={MORE}>{t("railCommitsMore")}</Link>
        </Widget>
      )}

      {data && data.latestPosts.length > 0 && (
        <Widget title={t("railBlogLabel")}>
          <ul className="divide-y divide-[var(--border)]">
            {data.latestPosts.map((p) => (
              <li key={p.slug}>
                <Link href={`/blog/${p.slug}`} className={`${ROW} py-2.5 leading-snug`}>{p.title}</Link>
              </li>
            ))}
          </ul>
          <Link href="/blog" className={MORE}>{t("railBlogMore")}</Link>
        </Widget>
      )}

      {data && (
        <Widget title={t("railPulseLabel")}>
          <dl className="space-y-1.5 text-[13px] text-white/70">
            {([
              ["railPulseActive", data.pulse.activeThisWeek],
              ["railPulseProjects", data.pulse.newProjects],
              ["railPulseEndorsements", data.pulse.endorsements],
            ] as const).map(([key, value]) => (
              <div key={key} className="flex justify-between gap-3">
                <dt>{t(key)}</dt>
                <dd className="font-extrabold tabular-nums text-white">{value}</dd>
              </div>
            ))}
          </dl>
        </Widget>
      )}
    </aside>
  );
}
