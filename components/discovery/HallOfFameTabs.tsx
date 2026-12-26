"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { BuildersHistoryViews } from "@/components/discovery/BuildersHistoryViews";
import { BuildsHistory } from "@/components/discovery/BuildsHistory";
import { Segmented } from "@/components/ui/Segmented";
import type { BdlsSlugIndex } from "@/lib/bdls-links";
import type { BuildWinnerItem } from "@/lib/build-winner-service";
import type { WinnerHistoryItem } from "@/lib/showcase-service";

export type HallOfFameTab = "builders" | "builds";

/** Los dos premios de la semana. Ambos paneles van en el HTML para que se puedan indexar. */
export function HallOfFameTabs({
  winners,
  noteSlugs,
  builds,
  initialTab,
}: {
  winners: WinnerHistoryItem[];
  noteSlugs: BdlsSlugIndex;
  builds: BuildWinnerItem[];
  initialTab: HallOfFameTab;
}) {
  const t = useTranslations("winnerHistory");
  const [tab, setTab] = useState<HallOfFameTab>(initialTab);

  const choose = (next: HallOfFameTab) => {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "builds") url.searchParams.set("tab", "builds");
    else url.searchParams.delete("tab");
    window.history.replaceState(null, "", url);
  };

  const label = (text: string, count: number) => (
    <>
      {text}
      <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-white/70">{count}</span>
    </>
  );

  return (
    <>
      <Segmented
        stretch
        label={t("tabsLabel")}
        value={tab}
        onChange={choose}
        options={[
          { value: "builders", label: label(t("tabBuilders"), winners.length) },
          { value: "builds", label: label(t("tabBuilds"), builds.length) },
        ]}
      />
      <section aria-label={t("tabBuilders")} hidden={tab !== "builders"} className="mt-6">
        <BuildersHistoryViews winners={winners} noteSlugs={noteSlugs} />
      </section>
      <section aria-label={t("tabBuilds")} hidden={tab !== "builds"} className="mt-6">
        <BuildsHistory builds={builds} />
      </section>
    </>
  );
}
