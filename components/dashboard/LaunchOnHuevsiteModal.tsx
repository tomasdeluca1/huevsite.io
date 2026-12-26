"use client";

import { useEffect, useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { ArrowUpRight, CalendarClock, X, Rocket, Loader2 } from "lucide-react";
import { ShareActionBar } from "@/components/share/ShareActionBar";
import { WEEKLY_LAUNCH_LIMIT, WEEKLY_LAUNCH_LIMIT_CODE, formatLaunchDate, isWeeklyLimitReached, type WeeklyQuota } from "@/lib/launch-limit";
import { launchShareUrl } from "@/lib/share-utils";
import { trackEvent } from "@/lib/track";

export function LaunchOnHuevsiteModal({
  open,
  onClose,
  blockId,
  title,
  isPro,
  accentColor = "#C8FF00",
}: {
  open: boolean;
  onClose: () => void;
  blockId: string | null;
  title: string;
  isPro: boolean;
  accentColor?: string;
}) {
  const t = useTranslations("dashboard.projects");
  const locale = useLocale();
  const titleId = useId();
  const [loading, setLoading] = useState(false);
  const [launchId, setLaunchId] = useState<string | null>(null);
  const [error, setError] = useState<"already" | "monthly" | "generic" | null>(null);
  const [quota, setQuota] = useState<WeeklyQuota | null>(null);
  const [checking, setChecking] = useState(false);

  // El lugar de la semana se consulta al abrir. Si falla, se puede intentar igual:
  // el que manda es el servidor.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setQuota(null);
    setChecking(true);
    fetch("/api/launches/quota", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted) setQuota(data?.weeklyQuota ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, [open, blockId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading) reset();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  if (!open || !blockId) return null;

  function reset() {
    setError(null);
    setLoading(false);
    setLaunchId(null);
    onClose();
  }

  const submit = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/launches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blockId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429 && data.code === WEEKLY_LAUNCH_LIMIT_CODE) {
        setQuota({
          used: WEEKLY_LAUNCH_LIMIT,
          limit: WEEKLY_LAUNCH_LIMIT,
          launchWeek: data.launchWeek,
          nextAvailableAt: data.nextAvailableAt ?? null,
          existingLaunchId: data.existingLaunchId ?? null,
        });
        setLoading(false);
        return;
      }
      if (res.status === 409) {
        setError("already");
        setLoading(false);
        return;
      }
      if (!res.ok) {
        setError(data.error === "monthly_limit" ? "monthly" : "generic");
        setLoading(false);
        return;
      }
      setLoading(false);
      setLaunchId(data.launchId);
    } catch {
      setError("generic");
      setLoading(false);
    }
  };

  const slotUsed = !!quota && isWeeklyLimitReached(quota);
  const nextDate = quota?.nextAvailableAt ? formatLaunchDate(quota.nextAvailableAt, locale) : null;

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={() => !loading && reset()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-[var(--surface)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-1">
          <h2 id={titleId} className="text-balance text-lg font-black text-white flex items-center gap-2">
            <Rocket size={18} style={{ color: accentColor }} aria-hidden /> {t(launchId ? "launchedTitle" : "launchTitle")}
          </h2>
          <button onClick={reset} className="-mr-3 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-white/60 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]" aria-label={t("close")}>
            <X size={18} />
          </button>
        </div>
        {launchId ? (
          <div role="status">
            <p className="mb-5 text-pretty text-sm leading-relaxed text-white/70">{t("launchedBody", { title })}</p>
            <ShareActionBar
              url={launchShareUrl(launchId)}
              title={title}
              text={t("launchedShareText", { title })}
              onShare={(channel) => trackEvent("launch_share_click", { launchId, source: "post_launch", channel })}
            />
            <Link
              href={`/feed?launch=${launchId}`}
              className="mt-3 flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-black text-black"
              style={{ backgroundColor: accentColor }}
            >
              {t("launchedView")} <ArrowUpRight size={15} aria-hidden />
            </Link>
          </div>
        ) : (
        <>
        <p className="text-pretty text-sm leading-relaxed text-white/70 mb-5">{t("launchHint", { title })}</p>

        <div className="space-y-3">
          <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 text-pretty text-sm leading-relaxed text-white/70">
            {t("launchWeeklyRule")}
            {!isPro && <p className="mt-1.5 text-xs text-white/60">{t("launchFreeMonthlyNote")}</p>}
          </div>

          <div role="status" aria-live="polite">
            {slotUsed && (
              <div className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent)]/[0.06] px-3 py-3">
                <p className="flex items-center gap-2 text-sm font-bold text-white">
                  <CalendarClock size={16} className="shrink-0" style={{ color: accentColor }} aria-hidden /> {t("launchWeeklyUsedTitle")}
                </p>
                {nextDate && <p className="mt-1 text-pretty text-sm tabular-nums text-white/75">{t("launchWeeklyUsedBody", { date: nextDate })}</p>}
                {quota.existingLaunchId && (
                  <Link
                    href={`/feed?launch=${quota.existingLaunchId}`}
                    className="-mb-2 mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-bold text-white underline decoration-white/30 underline-offset-4 hover:decoration-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                  >
                    {t("launchWeeklyUsedView")} <ArrowUpRight size={14} aria-hidden />
                  </Link>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={submit}
            disabled={loading || checking || slotUsed}
            className="w-full min-h-12 flex items-center justify-center gap-2 rounded-xl px-3 text-sm font-black text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:!bg-white/10 disabled:text-white/60"
            style={{ backgroundColor: accentColor }}
          >
            {loading || checking ? (
              <>
                <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden /> {t(loading ? "launchSubmitting" : "launchWeeklyChecking")}
              </>
            ) : slotUsed && nextDate ? (
              t("launchWeeklyUsedCta", { date: nextDate })
            ) : (
              <>
                <Rocket size={16} aria-hidden /> {t("launchConfirm")}
              </>
            )}
          </button>
          {error === "monthly" ? (
            <div role="alert" className="rounded-xl border border-[var(--accent)]/25 bg-[var(--accent)]/[0.06] px-3 py-2.5">
              <p className="text-sm text-white/80">{t("launchMonthlyLimit")}</p>
              <Link
                href="/precios"
                className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-black text-black"
                style={{ backgroundColor: accentColor }}
              >
                {t("launchMonthlyLimitCta")}
              </Link>
            </div>
          ) : error ? (
            <p role="alert" className="text-sm text-red-400">
              {t(error === "already" ? "launchAlready" : "launchError")}
            </p>
          ) : null}
        </div>
        </>
        )}
      </div>
    </div>
  );
}
