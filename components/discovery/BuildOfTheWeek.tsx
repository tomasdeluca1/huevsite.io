"use client";

import { ArrowUpRight } from "lucide-react";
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
      className="flex scroll-mt-40 flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-dashed border-white/20 p-3 md:scroll-mt-24 lg:scroll-mt-44"
    >
      <img
        src={featuredBuild.artwork[locale]}
        width={960}
        height={504}
        alt=""
        className="hidden h-auto w-28 shrink-0 rounded-lg outline outline-1 -outline-offset-1 outline-white/10 sm:block"
      />
      <div className="min-w-0 flex-1 basis-60">
        <p className="text-[11px] font-bold uppercase tracking-wider text-white/65">{t("sponsorSlotLabel")}</p>
        <h2 id="featured-sponsor-title" className="text-balance text-[15px] font-extrabold tracking-tight text-white">
          {featuredBuild.name}
        </h2>
        <p className="line-clamp-2 text-pretty text-[13px] leading-snug text-white/70">{t("buildOfTheWeekDescription")}</p>
      </div>
      <div className="flex items-center gap-1">
        <a
          href={buildOfTheWeekHref(featuredBuild.url)}
          target="_blank"
          rel="sponsored noopener noreferrer"
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg text-[13px] font-bold text-white underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-white active:text-white/80 ${FOCUS_RING}`}
        >
          {t("buildOfTheWeekVisit")} <ArrowUpRight size={14} aria-hidden="true" />
        </a>
        <ShareMenu
          url={buildOfTheWeekShareUrl()}
          title={featuredBuild.name}
          text={t("buildOfTheWeekShareText", { name: featuredBuild.name })}
          label={t("buildOfTheWeekShareLabel", { name: featuredBuild.name })}
          onShare={(channel) => trackEvent("build_of_the_week_share", { build: featuredBuild.name, channel })}
          className={`grid h-11 w-11 place-items-center rounded-xl text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white active:bg-white/10 ${FOCUS_RING}`}
        />
      </div>
    </section>
  );
}
