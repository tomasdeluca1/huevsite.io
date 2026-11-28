"use client";

import { useMemo, type MouseEventHandler } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Eye, Trophy } from "lucide-react";
import { getContrastColor, type BlockType, type ProfileData } from "@/lib/profile-types";
import { ALL_BADGE_KEYS } from "@/lib/profile-badges";
import { getBadgeProgress, summarizeQuests, type QuestAction } from "@/lib/badge-progress";
import { BadgeItem } from "@/components/profile/BadgeItem";
import type { ProfilePulse } from "@/app/api/profile/pulse/route";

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
}

function ctaLabel(action: QuestAction | undefined, t: (key: string) => string) {
  if (!action) return t("share");
  switch (action.kind) {
    case "addBlock":
      return t("homeCtaAdd");
    case "editProfile":
      return t("homeCtaEdit");
    case "share":
      return t("share");
    case "upgrade":
      return t("homeCtaUpgrade");
    case "link":
      return t("homeCtaReferrals");
  }
}

// La primera pantalla del dashboard en el celular: de un vistazo cómo está el
// perfil (score, checklist de perfil completo, visitas reales) y un solo paso
// siguiente, el mismo que ya calcula el panel de quests.
export function DashboardHome({
  profile,
  pulse,
  visibleBlockCount,
  onEdit,
  onAddBlock,
  onEditProfile,
  onShare,
  onUpgrade,
  onScoreInfo,
  onOpenStats,
}: Props) {
  const t = useTranslations("dashboard.shell");
  const router = useRouter();
  const ink = getContrastColor(profile.accentColor);
  const score = profile.builderScore || 0;
  const earned = profile.badges || [];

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
    return {
      top: summarizeQuests(progress).topQuest,
      complete: progress.find((quest) => quest.key === "profile_complete"),
    };
  }, [profile, visibleBlockCount]);

  const run = (opener: HTMLButtonElement) => {
    const action = top?.action;
    if (!action) {
      onShare(opener);
      return;
    }
    switch (action.kind) {
      case "addBlock":
        onAddBlock(action.blockType);
        break;
      case "editProfile":
        onEditProfile();
        break;
      case "share":
        onShare(opener);
        break;
      case "upgrade":
        onUpgrade();
        break;
      case "link":
        router.push(action.href);
        break;
    }
  };

  const initial = (profile.displayName || profile.username || "?").charAt(0).toUpperCase();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 md:grid md:grid-cols-2 md:items-start md:gap-6">
      <header className="flex items-center gap-3 md:col-span-2">
        {profile.avatarUrl ? (
          <img src={profile.avatarUrl} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover" />
        ) : (
          <span
            className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-xl font-extrabold"
            style={{ background: profile.accentColor, color: ink }}
          >
            {initial}
          </span>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-[1.65rem] font-extrabold leading-none tracking-tight text-white">
            {profile.displayName || profile.username}
          </h1>
          <p className="mt-1 truncate font-mono text-[13px] text-white/45">@{profile.username}</p>
        </div>
      </header>

      <section className="order-1 rounded-[28px] border border-[var(--accent)]/35 bg-[var(--accent)]/[0.07] p-5 md:order-none md:row-span-3">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">{t("homeNext")}</p>
        <h2 className="mt-2 text-[1.35rem] font-extrabold leading-tight tracking-tight text-white">
          {top ? top.label : t("homeNextDone")}
        </h2>
        <p className="mt-2 text-[14.5px] leading-relaxed text-white/70">
          {top ? top.hint : t("homeNextDoneBody")}
        </p>
        <button
          type="button"
          onClick={(event) => run(event.currentTarget)}
          className="mt-4 flex min-h-12 w-full items-center justify-center rounded-2xl px-4 text-[15px] font-extrabold"
          style={{ background: profile.accentColor, color: ink }}
        >
          {ctaLabel(top?.action, t)}
        </button>
        <button
          type="button"
          onClick={onEdit}
          className="mt-1 flex min-h-11 w-full items-center justify-center rounded-2xl text-[14px] font-bold text-white/60"
        >
          {t("homeEditBoard")}
        </button>
      </section>

      <div className="order-2 flex flex-col gap-4 md:order-none">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onScoreInfo}
            className="flex min-h-[108px] flex-col items-start justify-between rounded-[24px] border border-white/[0.08] bg-white/[0.03] p-4 text-left"
          >
            <span className="flex w-full items-center justify-between gap-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-white/40">
              <span className="min-w-0 truncate">{t("homeScore")}</span>
              <Trophy size={15} className="shrink-0 text-[var(--accent)]" />
            </span>
            <span className="text-4xl font-extrabold tabular-nums tracking-tight text-white">{score}</span>
          </button>

          {complete && (
            <div className="flex min-h-[108px] flex-col items-start justify-between rounded-[24px] border border-white/[0.08] bg-white/[0.03] p-4">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-white/40">{t("homeComplete")}</span>
              <span className="text-4xl font-extrabold tabular-nums tracking-tight text-white">
                {complete.current}
                <span className="text-lg text-white/35">/{complete.target}</span>
              </span>
              <span className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.round(complete.ratio * 100)}%` }} />
              </span>
            </div>
          )}
        </div>

        {pulse && (
          <button
            type="button"
            onClick={onOpenStats}
            className="flex min-h-[72px] w-full items-center gap-3 rounded-[24px] border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-left"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--accent)]/10 text-[var(--accent)]">
              <Eye size={18} />
            </span>
            <span className="min-w-0 text-[14px] leading-snug text-white/70">
              {pulse.viewsWeek > 0 ? (
                t.rich("pulseViews", {
                  n: pulse.viewsWeek,
                  today: pulse.viewsToday,
                  strong: (chunks) => <strong className="font-extrabold text-white">{chunks}</strong>,
                })
              ) : (
                t("pulseNoViews")
              )}
              {pulse.wall ? (
                <span className="mt-1 block text-[13px] text-white/45">
                  {t.rich("pulseWall", {
                    rank: pulse.wall.rank,
                    total: pulse.wall.total,
                    strong: (chunks) => <strong className="font-extrabold text-white">{chunks}</strong>,
                  })}
                </span>
              ) : (
                <span className="mt-1 block text-[13px] text-white/45">{t("pulseNoWall")}</span>
              )}
            </span>
          </button>
        )}

        <section className="rounded-[24px] border border-white/[0.08] bg-white/[0.03] p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-white/40">{t("homeBadges")}</h2>
            <button type="button" onClick={onOpenStats} className="min-h-11 text-[13px] font-bold text-white/55">
              {t("homeSeeBadges")} · {earned.length}/{ALL_BADGE_KEYS.length}
            </button>
          </div>
          {earned.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-3">
              {earned.map((badge) => (
                <BadgeItem key={badge.key} badge={badge} earned size="md" />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
