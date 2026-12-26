import { weekLabel } from "@/lib/launch-week";

/** La semana de un premio, con el laurel. Lo usan Builders y Builds. */
export function WeekBadge({ week, locale }: { week: string; locale: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-xs font-bold tabular-nums text-[var(--accent)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/badge/laurel-dark.png" alt="" className="-ml-1.5 h-5 w-auto shrink-0" />
      <span className="truncate">{weekLabel(week, locale)} {week.slice(0, 4)}</span>
    </span>
  );
}
