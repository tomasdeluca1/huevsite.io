"use client";

import { ArrowUpRight, Share2 } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ShareMenu } from "@/components/share/ShareMenu";
import { FOCUS_RING } from "@/components/ui/classes";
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

/**
 * El espacio del sponsor en Builders Hunt. No es el premio Build of the Week
 * (ese sale de lib/build-winner-service.ts): por eso va sin laurel, con borde
 * punteado y con la etiqueta de sponsor.
 */
export function BuildOfTheWeek({ enabled }: { enabled: boolean }) {
  const t = useTranslations("feed");
  const locale = useLocale() === "en" ? "en" : "es";
  if (!enabled) return null;

  return (
    <section
      id={BUILD_OF_THE_WEEK_ANCHOR}
      aria-labelledby="featured-sponsor-title"
      className="scroll-mt-40 rounded-2xl border border-dashed border-white/20 p-3 sm:p-4 md:scroll-mt-24"
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="rounded-md bg-white/10 px-2 py-1 text-[11px] font-bold uppercase leading-none tracking-wider text-white/85">
          {t("sponsorSlotLabel")}
        </p>
        <Link
          href="/feed/sponsor"
          className={`-my-2 inline-flex min-h-11 items-center gap-1 rounded-lg text-xs text-white/65 transition-colors hover:text-white ${FOCUS_RING}`}
        >
          {t("buildOfTheWeekSponsor")} <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
      </div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <img
          src={featuredBuild.artwork[locale]}
          width={960}
          height={504}
          alt=""
          className="hidden h-auto w-52 shrink-0 rounded-lg outline outline-1 -outline-offset-1 outline-white/10 sm:block"
        />
        <div className="min-w-0 flex-1">
          <h2 id="featured-sponsor-title" className="text-balance text-lg font-extrabold tracking-tight text-white">
            {featuredBuild.name}
          </h2>
          <p className="mt-1 text-pretty text-[13px] leading-relaxed text-white/70">{t("buildOfTheWeekDescription")}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a
              href={buildOfTheWeekHref(featuredBuild.url)}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/20 px-4 text-[13px] font-extrabold text-white transition-colors hover:border-white/40 active:bg-white/[0.06] ${FOCUS_RING}`}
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
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-bold text-white/70 transition-colors hover:text-white active:bg-white/[0.06] ${FOCUS_RING}`}
            >
              <Share2 size={14} aria-hidden="true" /> {t("buildOfTheWeekShare")}
            </ShareMenu>
          </div>
        </div>
      </div>
    </section>
  );
}
