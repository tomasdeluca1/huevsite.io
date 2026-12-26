"use client";

import { ArrowUpRight, Share2 } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ShareMenu } from "@/components/share/ShareMenu";
import { buildOfTheWeekHref } from "@/lib/outbound-utm";
import { BUILD_OF_THE_WEEK_ANCHOR, buildOfTheWeekShareUrl } from "@/lib/share-utils";
import { trackEvent } from "@/lib/track";

const featuredBuild = {
  name: "Anti Web Slop",
  url: "https://antiwebslop.com/",
  artwork: {
    es: "/build-of-the-week/anti-web-slop-es.webp",
    en: "/build-of-the-week/anti-web-slop-en.webp",
  },
};

export function BuildOfTheWeek({ enabled }: { enabled: boolean }) {
  const t = useTranslations("feed");
  const locale = useLocale() === "en" ? "en" : "es";
  if (!enabled) return null;

  return (
    <section
      id={BUILD_OF_THE_WEEK_ANCHOR}
      aria-labelledby="build-of-the-week-title"
      className="mb-5 scroll-mt-6 rounded-3xl border border-[var(--accent)]/25 bg-[var(--surface)] p-4 sm:p-5"
    >
      <div className="grid items-center gap-4 sm:grid-cols-2 sm:gap-6">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--accent)]">
            <img src="/badge/laurel-dark.png" alt="" className="h-6 w-auto" />
            {t("buildOfTheWeek")}
          </p>
          <h2 id="build-of-the-week-title" className="mt-2 text-balance text-xl font-extrabold tracking-tight text-white sm:text-2xl">
            {featuredBuild.name}
          </h2>
          <p className="mt-1.5 max-w-sm text-pretty text-sm leading-relaxed text-[var(--text-dim)]">
            {t("buildOfTheWeekDescription")}
          </p>
          <p className="mt-2 max-w-sm text-pretty text-xs leading-relaxed text-white/70">
            {t("buildOfTheWeekRule")}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a
              href={buildOfTheWeekHref(featuredBuild.url)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-extrabold text-black hover:brightness-110 active:brightness-95 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              {t("buildOfTheWeekVisit")} <ArrowUpRight size={14} aria-hidden="true" />
            </a>
            <ShareMenu
              url={buildOfTheWeekShareUrl()}
              title={featuredBuild.name}
              text={t("buildOfTheWeekShareText", { name: featuredBuild.name })}
              label={t("buildOfTheWeekShareLabel", { name: featuredBuild.name })}
              align="left"
              onShare={(channel) => trackEvent("build_of_the_week_share", { build: featuredBuild.name, channel })}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-bold text-white/80 transition-colors hover:border-white/25 hover:text-white active:bg-white/[0.06] focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              <Share2 size={14} aria-hidden="true" /> {t("buildOfTheWeekShare")}
            </ShareMenu>
          </div>
        </div>
        <img
          src={featuredBuild.artwork[locale]}
          width={960}
          height={504}
          alt=""
          className="h-auto w-full rounded-xl border border-white/10"
        />
      </div>
      <div className="mt-3 flex justify-end border-t border-[var(--border)] pt-1">
        <Link
          href="/feed/sponsor"
          className="inline-flex min-h-11 items-center gap-1 rounded text-xs text-[var(--text-dim)] hover:text-white focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          {t("buildOfTheWeekSponsor")} <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
