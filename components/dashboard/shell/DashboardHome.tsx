"use client";

import { useMemo, type MouseEventHandler } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight, Compass, Pencil, Rocket, Trophy } from "lucide-react";
import { getContrastColor, type BlockType, type ProfileData } from "@/lib/profile-types";
import { getBadgeProgress, summarizeQuests, type QuestAction } from "@/lib/badge-progress";
import type { ProfilePulse } from "@/app/api/profile/pulse/route";
import { DashboardSponsor, useWeeklySponsor } from "./DashboardSponsor";
import { PendingSuggestionBanner } from "@/components/dashboard/PendingSuggestionBanner";

interface Props {
  profile: ProfileData;
  pulse: ProfilePulse | null;
  visibleBlockCount: number;
  onEdit: () => void;
  onAddBlock: (type: BlockType) => void;
  onEditProfile: () => void;
  onShare: (opener: HTMLButtonElement) => void;
  onUpgrade: () => void;
  onScoreInfo: MouseEventHandler<HTMLButtonElement>;
  onOpenStats: () => void;
  onSubmitBuild: () => void;
}

function ctaLabel(action: QuestAction | undefined, t: (key: string) => string) {
  if (!action) return t("share");
  switch (action.kind) {
    case "addBlock": return t("homeCtaAdd");
    case "editProfile": return t("homeCtaEdit");
    case "share": return t("share");
    case "upgrade": return t("homeCtaUpgrade");
    case "link": return t("homeCtaReferrals");
  }
}

export function DashboardHome({ profile, pulse, visibleBlockCount, onEdit, onAddBlock, onEditProfile, onShare, onUpgrade, onScoreInfo, onOpenStats, onSubmitBuild }: Props) {
  const t = useTranslations("dashboard.shell");
  const tb = useTranslations("dashboard.submitBuild");
  const td = useTranslations("discovery");
  const router = useRouter();
  const sponsor = useWeeklySponsor();
  const ink = getContrastColor(profile.accentColor);
  const { top, complete } = useMemo(() => {
    const progress = getBadgeProgress({
      name: profile.displayName,
      avatarUrl: profile.avatarUrl,
      githubHandle: profile.githubHandle,
      tagline: profile.tagline,
      builderScore: profile.builderScore,
      hasProAccess: profile.hasProAccess,
      proReferralsCount: profile.proReferralsCount,
      isWinner: profile.isWinner,
      blocks: profile.blocks as Array<{ type: string; visible?: boolean; links?: unknown[]; data?: unknown }>,
      visibleBlockCount,
    });
    return { top: summarizeQuests(progress).topQuest, complete: progress.find((quest) => quest.key === "profile_complete") };
  }, [profile, visibleBlockCount]);

  const run = (opener: HTMLButtonElement) => {
    const action = top?.action;
    if (!action) return onShare(opener);
    switch (action.kind) {
      case "addBlock": onAddBlock(action.blockType); break;
      case "editProfile": onEditProfile(); break;
      case "share": onShare(opener); break;
      case "upgrade": onUpgrade(); break;
      case "link": router.push(action.href); break;
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 md:space-y-8">
      <header>
        <p className="mb-2 text-sm text-white/60">{t("tabHome")}</p>
        <h1 className="text-balance break-words text-3xl font-extrabold tracking-tight text-white md:text-4xl">{t("homeWelcome", { name: profile.displayName || profile.username })}</h1>
        <p className="mt-2 text-pretty text-sm leading-relaxed text-white/60">{t("homeIntro")}</p>
      </header>

      <PendingSuggestionBanner />

      <div className={`grid items-start gap-6 ${sponsor ? "lg:grid-cols-[minmax(0,1fr)_280px]" : ""}`}>
        <div className="min-w-0 space-y-5">
          <section className="rounded-3xl border border-white/10 bg-white/[0.025] p-5 md:p-6">
            <div className="flex items-center gap-3">
              {profile.avatarUrl ? <img src={profile.avatarUrl} alt="" className="h-12 w-12 shrink-0 rounded-2xl object-cover" /> : (
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-lg font-bold" style={{ background: profile.accentColor, color: ink }}>{(profile.displayName || profile.username).charAt(0).toUpperCase()}</span>
              )}
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-white">{t("homeYourProfile")}</h2>
                <p className="truncate font-mono text-xs text-white/60">huevsite.io/{profile.username}</p>
              </div>
            </div>
            <button type="button" onClick={onEdit} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold transition-[filter] hover:brightness-110 active:brightness-90 sm:w-auto" style={{ background: profile.accentColor, color: ink }}>
              <Pencil size={16} />{t("homeEditProfile")}<ArrowRight size={16} />
            </button>
            <div className="mt-6 grid grid-cols-3 border-t border-white/[0.08] pt-5">
              <button type="button" onClick={onOpenStats} className="min-w-0 text-left">
                <span className="block text-2xl font-extrabold tabular-nums text-white">{pulse ? pulse.viewsWeek : "-"}</span>
                <span className="text-xs text-white/60">{t("homeViewsWeek")}</span>
              </button>
              <button type="button" onClick={onScoreInfo} className="min-w-0 border-l border-white/[0.08] pl-3 text-left">
                <span className="block text-2xl font-extrabold tabular-nums text-[var(--accent)]">{profile.builderScore || 0}</span>
                <span className="text-xs text-white/60">{t("homeScore")}</span>
              </button>
              <div className="min-w-0 border-l border-white/[0.08] pl-3 text-left">
                <span className="block text-2xl font-extrabold tabular-nums text-white">{complete ? Math.round(complete.ratio * 100) + "%" : "-"}</span>
                <span className="text-xs text-white/60">{t("homeCompletion")}</span>
              </div>
            </div>
          </section>

          <section className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-2xl border border-white/[0.08] p-5">
            <div className="min-w-0 flex-1 basis-60">
              <h2 className="text-balance font-bold text-white">{tb("homeTitle")}</h2>
              <p className="mt-1 text-pretty text-sm leading-relaxed text-white/65">{tb("homeBody")}</p>
            </div>
            <button type="button" onClick={onSubmitBuild} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/20 px-5 text-sm font-extrabold text-white transition-colors hover:border-white/40 active:bg-white/[0.06] sm:w-auto">
              <Rocket size={16} aria-hidden className="text-[var(--accent)]" />{tb("cta")}
            </button>
          </section>

          <section className="rounded-2xl border border-white/[0.08] p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-white/60">{t("homeNext")}</p>
            <h2 className="mt-2 font-bold text-white">{top ? top.label : t("homeNextDone")}</h2>
            <p className="mt-1 text-pretty text-sm leading-relaxed text-white/60">{top ? top.hint : t("homeNextDoneBody")}</p>
            <button type="button" onClick={(event) => run(event.currentTarget)} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--accent)]">{ctaLabel(top?.action, t)}<ArrowRight size={14} /></button>
          </section>

          <nav aria-label={t("homeCommunity")} className="flex flex-wrap gap-x-5 gap-y-1">
            {[{ href: "/feed", label: "navBuildersHunt", Icon: Rocket }, { href: "/explore", label: "navExplore", Icon: Compass }, { href: "/leaderboard", label: "navRanking", Icon: Trophy }].map(({ href, label, Icon }) => (
              <Link key={href} href={href} className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-white/60 hover:text-white"><Icon size={14} />{td(label)}</Link>
            ))}
          </nav>
        </div>
        <DashboardSponsor sponsor={sponsor} />
      </div>
    </div>
  );
}
