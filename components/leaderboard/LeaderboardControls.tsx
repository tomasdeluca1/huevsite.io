import { useTranslations } from "next-intl";
import { Flame, GitCommitHorizontal, MessageSquareQuote, ThumbsUp, Users } from "lucide-react";
import { PillTabs } from "@/components/leaderboard/PillTabs";
import type { CommitsRange, PrimaryTab } from "@/components/leaderboard/ranking";

const TABS = [
  { value: "score", icon: Flame },
  { value: "commits", icon: GitCommitHorizontal },
  { value: "followers", icon: Users },
  { value: "nominations", icon: ThumbsUp },
  { value: "endorsements", icon: MessageSquareQuote },
] as const;

const RANGES: readonly CommitsRange[] = ["year", "month"];

/** Qué se rankea y, en commits, de qué período. */
export function LeaderboardControls({ tab, onTab, range, onRange }: {
  tab: PrimaryTab;
  onTab: (tab: PrimaryTab) => void;
  range: CommitsRange;
  onRange: (range: CommitsRange) => void;
}) {
  const t = useTranslations("leaderboard");
  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
      <PillTabs
        label={t("tabsLabel")}
        value={tab}
        onChange={onTab}
        className="lg:w-[736px]"
        optionClassName="min-h-14 flex-col gap-1 px-0.5 text-[11px] tracking-tight max-[359px]:text-[10px] md:min-h-11 md:flex-row md:gap-2 md:text-[13px] md:tracking-normal"
        options={TABS.map(({ value, icon: Icon }) => ({
          value,
          label: (
            <>
              <Icon size={16} aria-hidden className="shrink-0" />
              <span className="max-w-full truncate md:hidden">{t(`tabShort_${value}`)}</span>
              <span className="hidden truncate md:inline">{t(`tab_${value}`)}</span>
            </>
          ),
        }))}
      />
      {tab === "commits" && (
        <PillTabs
          label={t("rangeLabel")}
          value={range}
          onChange={onRange}
          className="md:w-44"
          optionClassName="min-h-11 text-[13px]"
          options={RANGES.map((value) => ({ value, label: t(`commits_range_${value}`) }))}
        />
      )}
    </div>
  );
}
