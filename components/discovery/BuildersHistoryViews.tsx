"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { LayoutList, GitCommitVertical } from "lucide-react";
import { BuilderAvatar } from "@/components/discovery/BuilderAvatar";
import { WeekBadge } from "@/components/discovery/WeekBadge";
import { CARD, FOCUS_RING, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/ui/classes";
import { Segmented } from "@/components/ui/Segmented";
import { resolveBdlsSlug, type BdlsSlugIndex } from "@/lib/bdls-links";
import type { WinnerHistoryItem } from "@/lib/showcase-service";

type View = "timeline" | "list";

export function BuildersHistoryViews({
  winners,
  noteSlugs,
}: {
  winners: WinnerHistoryItem[];
  noteSlugs: BdlsSlugIndex;
}) {
  const t = useTranslations("winnerHistory");
  const locale = useLocale();
  const [view, setView] = useState<View>("timeline");

  if (winners.length === 0) {
    return <p className="rounded-2xl border border-dashed border-white/15 px-6 py-14 text-center text-sm text-white/65">{t("empty")}</p>;
  }

  const body = (w: WinnerHistoryItem) => {
    const noteSlug = resolveBdlsSlug(noteSlugs, w.username, w.week);
    return (
      <>
        <Link href={`/${w.username}`} className={`group flex min-w-0 items-center gap-3 rounded-xl ${FOCUS_RING}`}>
          <BuilderAvatar name={w.name} image={w.image} size={48} />
          <span className="min-w-0">
            <span className="block truncate text-base font-extrabold tracking-tight text-white transition-colors group-hover:text-[var(--accent)]">{w.name}</span>
            <span className="block truncate text-[13px] tabular-nums text-white/60">@{w.username} · {w.builderScore} score</span>
          </span>
        </Link>
        {w.tagline && <p className="line-clamp-2 text-pretty text-[13px] leading-relaxed text-white/65">{w.tagline}</p>}
        <div className="mt-auto flex items-center gap-2">
          {noteSlug && (
            <Link href={`/blog/${noteSlug}`} className={`${SECONDARY_BUTTON} flex-1 !px-4 !text-[13px] sm:flex-none`}>
              {t("readPost")}
            </Link>
          )}
          <Link href={`/${w.username}`} className={`${noteSlug ? PRIMARY_BUTTON : SECONDARY_BUTTON} flex-1 !px-4 !text-[13px] sm:flex-none`}>
            {t("profile")}
          </Link>
        </div>
      </>
    );
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-pretty text-sm text-white/65">{t("buildersIntro")}</p>
        <Segmented
          label={t("viewLabel")}
          value={view}
          onChange={setView}
          options={[
            { value: "timeline", label: <><GitCommitVertical size={14} aria-hidden /> {t("viewTimeline")}</> },
            { value: "list", label: <><LayoutList size={14} aria-hidden /> {t("viewList")}</> },
          ]}
        />
      </div>

      {view === "list" ? (
        <ol className="grid gap-3 sm:grid-cols-2">
          {winners.map((w) => (
            <li key={`${w.week}-${w.username}`} className={`${CARD} flex min-w-0 flex-col gap-3 p-4`}>
              <WeekBadge week={w.week} locale={locale} />
              {body(w)}
            </li>
          ))}
        </ol>
      ) : (
        <ol className="relative ml-1.5 border-l border-white/10 pl-6 sm:pl-8">
          {winners.map((w) => (
            <li key={`${w.week}-${w.username}`} className="relative pb-6 last:pb-0">
              <span aria-hidden className="absolute -left-[31px] top-1 h-3 w-3 rounded-full bg-[var(--accent)] ring-4 ring-[var(--bg)] sm:-left-[39px]" />
              <div className="mb-2.5"><WeekBadge week={w.week} locale={locale} /></div>
              <div className={`${CARD} flex min-w-0 flex-col gap-3 p-4`}>{body(w)}</div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
