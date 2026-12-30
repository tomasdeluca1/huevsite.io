import { useFormatter, useTranslations } from "next-intl";
import { LocateFixed } from "lucide-react";
import { MY_RANK_ID, metricOf, type LbProfile, type RankingSort } from "@/components/leaderboard/ranking";
import { FOCUS_RING } from "@/components/ui/classes";

function jumpToMyRank() {
  const target = document.getElementById(MY_RANK_ID);
  if (!target) return;
  // "instant" y no "auto": globals.css pone scroll-behavior: smooth en <html>.
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduce ? "instant" : "smooth", block: "center" });
  target.focus({ preventScroll: true });
}

/**
 * Dónde está quien mira, siempre a la vista. Se dibuja al final (order-last) y
 * queda pegada abajo mientras se recorre la lista, pero en el HTML va primero
 * para llegar con el teclado sin pasar por todas las filas.
 */
export function MyPosition({ profile, rank, sort }: { profile: LbProfile; rank: number; sort: RankingSort }) {
  const t = useTranslations("leaderboard");
  const format = useFormatter();
  return (
    <button
      type="button"
      onClick={jumpToMyRank}
      className={`sticky bottom-4 z-30 order-last flex min-h-14 w-full items-center gap-3 rounded-2xl border border-[var(--accent-mid)] bg-[var(--surface2)] px-4 text-left shadow-[0_12px_32px_rgba(0,0,0,0.6)] hover:border-[var(--accent)] active:bg-[var(--border)] sm:w-auto sm:self-center ${FOCUS_RING}`}
    >
      <span className="shrink-0 text-[13px] font-semibold text-white/75">{t("myPosition")}</span>{" "}
      <span className="text-xl font-extrabold tracking-tight tabular-nums text-[var(--accent)]">#{rank}</span>{" "}
      <span className="text-[13px] font-semibold tabular-nums text-white/75 max-sm:sr-only">
        {format.number(metricOf(profile, sort))} {t(`unit_${sort}`)}
      </span>{" "}
      <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 text-[13px] font-bold text-white sm:ml-4">
        <LocateFixed size={15} aria-hidden /> {t("myPositionJump")}
      </span>
    </button>
  );
}
