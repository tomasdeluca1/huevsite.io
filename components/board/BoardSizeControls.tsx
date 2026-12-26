"use client";

import { useTranslations } from "next-intl";
import { SIZE_PRESETS, clampSpan } from "@/lib/board-layout";

interface Props {
  colSpan: number;
  rowSpan: number;
  onChange: (colSpan: number, rowSpan: number) => void;
  compact?: boolean;
}

export function BoardSizeControls({ colSpan, rowSpan, onChange, compact = false }: Props) {
  const t = useTranslations("dashboard.sortableBlock");
  const set = (col: number, row: number) => onChange(clampSpan(col), clampSpan(row));

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${compact ? "" : "gap-2"}`}>
      <div className="flex items-center overflow-hidden rounded-lg border border-white/15 bg-black/50">
        <button type="button" aria-label={t("decreaseWidth")} onClick={() => set(colSpan - 1, rowSpan)} className="grid h-11 min-w-11 place-items-center text-xs font-bold text-white/70 hover:bg-white/10 active:bg-white/15 md:h-9 md:min-w-9">
          W-
        </button>
        <span className="px-1.5 font-mono text-[11px] font-bold tabular-nums text-[var(--accent)]">{colSpan}</span>
        <button type="button" aria-label={t("increaseWidth")} onClick={() => set(colSpan + 1, rowSpan)} className="grid h-11 min-w-11 place-items-center text-xs font-bold text-white/70 hover:bg-white/10 active:bg-white/15 md:h-9 md:min-w-9">
          W+
        </button>
      </div>
      <div className="flex items-center overflow-hidden rounded-lg border border-white/15 bg-black/50">
        <button type="button" aria-label={t("decreaseHeight")} onClick={() => set(colSpan, rowSpan - 1)} className="grid h-11 min-w-11 place-items-center text-xs font-bold text-white/70 hover:bg-white/10 active:bg-white/15 md:h-9 md:min-w-9">
          H-
        </button>
        <span className="px-1.5 font-mono text-[11px] font-bold tabular-nums text-[var(--accent)]">{rowSpan}</span>
        <button type="button" aria-label={t("increaseHeight")} onClick={() => set(colSpan, rowSpan + 1)} className="grid h-11 min-w-11 place-items-center text-xs font-bold text-white/70 hover:bg-white/10 active:bg-white/15 md:h-9 md:min-w-9">
          H+
        </button>
      </div>
      {SIZE_PRESETS.map((preset) => {
        const active = colSpan === preset.col && rowSpan === preset.row;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => set(preset.col, preset.row)}
            className={`min-h-11 min-w-11 rounded-lg border px-2 font-mono text-[10px] font-bold md:min-h-9 md:min-w-0 ${compact ? "max-md:hidden" : ""} ${active ? "border-[var(--accent)] bg-[var(--accent)] text-black" : "border-white/15 text-white/65 hover:border-white/30"}`}
          >
            {preset.id}
          </button>
        );
      })}
    </div>
  );
}
