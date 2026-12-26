"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { FOCUS_RING } from "@/components/ui/classes";
import {
  SCORE_RULE_VALUES,
  scoreFormula,
  type ScoreBreakdown as Breakdown,
  type ScoreCategoryKey,
  type ScoreItemKey,
} from "@/lib/builder-score-breakdown";

const CATEGORY_COLOR: Record<ScoreCategoryKey, string> = {
  identity: "var(--text)",
  blocks: "var(--accent)",
  community: "var(--blue)",
  awards: "var(--orange)",
};

type Row = { key: ScoreItemKey; href: string; count?: number; points?: number };

interface Props {
  /** null: sin desglose, se muestra la fórmula. */
  breakdown: Breakdown | null;
  /** El puntaje guardado, para mostrarlo aunque no haya desglose. */
  score?: number | null;
  /** Origen de los links cuando el perfil se ve en un dominio propio. "" en huevsite.io. */
  baseUrl?: string;
  onNavigate: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
}

/** El contenido del modal de Builder Score: el total, de dónde sale y cómo sumar en cada cosa. */
export function ScoreBreakdown({ breakdown, score, baseUrl = "", onNavigate }: Props) {
  const t = useTranslations("shared.scoreInfo");
  const number = new Intl.NumberFormat(useLocale());
  const signed = (points: number) => `${points > 0 ? "+" : points < 0 ? "−" : ""}${number.format(Math.abs(points))}`;
  const total = breakdown?.total ?? (score || null);
  const categories: { key: ScoreCategoryKey; points?: number; items: Row[] }[] = breakdown?.categories ?? scoreFormula();

  const row = (item: Row) => (
    <li key={item.key}>
      <Link
        href={item.href.startsWith("/") ? `${baseUrl}${item.href}` : item.href}
        onClick={(event) => onNavigate(event, item.href)}
        className={`group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-white/[0.05] ${FOCUS_RING} focus-visible:!-outline-offset-2`}
      >
        <span className="min-w-0 flex-1">
          <span className={`block text-sm font-semibold leading-snug ${item.points === 0 ? "text-white/65" : "text-white"}`}>
            {t(`items.${item.key}`)}
            {!!item.count && <span className="ml-1.5 font-normal tabular-nums text-white/60">×{number.format(item.count)}</span>}
          </span>
          <span className="block text-pretty text-[13px] leading-snug text-white/60">{t(`rules.${item.key}`, SCORE_RULE_VALUES)}</span>
        </span>
        {item.points !== undefined && (
          <span className={`shrink-0 text-sm font-bold tabular-nums ${item.points === 0 ? "text-white/60" : "text-white"}`}>{signed(item.points)}</span>
        )}
        <ChevronRight size={15} aria-hidden className="shrink-0 text-white/40 transition group-hover:translate-x-0.5 group-hover:text-white" />
      </Link>
    </li>
  );

  return (
    <div className="space-y-7">
      {total !== null && (
        <div>
          <p className="text-sm text-white/65">{t("totalLabel")}</p>
          <p className="mt-1 text-5xl font-extrabold leading-none tracking-tight tabular-nums text-white md:text-6xl">{number.format(total)}</p>
          {breakdown && (
            <>
              <div aria-hidden className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-white/[0.06]">
                {breakdown.categories.filter((category) => category.points > 0).map((category) => (
                  <span key={category.key} className="min-w-1" style={{ flexGrow: category.points, flexBasis: 0, background: CATEGORY_COLOR[category.key] }} />
                ))}
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                {breakdown.categories.map((category) => (
                  <div key={category.key} className="flex flex-col">
                    <dt className="order-2 text-[13px] leading-snug text-white/65">{t(`categories.${category.key}`)}</dt>
                    <dd className="flex items-center gap-1.5 text-sm font-bold tabular-nums text-white">
                      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: CATEGORY_COLOR[category.key] }} />
                      {t("percent", { value: category.percent })}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>
      )}

      {!breakdown && <p className="text-pretty text-sm leading-relaxed text-white/75">{t("formulaIntro")}</p>}

      {categories.map((category) => (
        <section key={category.key} aria-labelledby={`score-${category.key}`}>
          <div className="flex items-center gap-2.5 border-b border-white/10 px-3 pb-2.5">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CATEGORY_COLOR[category.key] }} />
            <h3 id={`score-${category.key}`} className="min-w-0 flex-1 text-base font-extrabold tracking-tight text-white">{t(`categories.${category.key}`)}</h3>
            {category.points !== undefined && (
              <span className="pr-[27px] text-base font-extrabold tabular-nums text-white">{number.format(category.points)}</span>
            )}
          </div>
          <ul className="mt-1.5">{category.items.map(row)}</ul>
        </section>
      ))}

      {breakdown && (
        <div className="flex items-baseline justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-pretty text-sm tabular-nums text-white/65">
            {breakdown.categories.map((category, i) => (
              <span key={category.key}>
                {i === 0 ? "" : category.points < 0 ? " − " : " + "}
                {number.format(i === 0 ? category.points : Math.abs(category.points))}
              </span>
            ))}
          </p>
          <p className="shrink-0 text-lg font-extrabold tabular-nums text-white">= {number.format(breakdown.total)}</p>
        </div>
      )}
    </div>
  );
}
