import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { safeHref } from "@/lib/safe-url";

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
      aria-labelledby="build-of-the-week-title"
      className="mb-5 overflow-hidden rounded-3xl border border-[var(--accent)]/25 bg-[var(--surface)] p-4 sm:p-5"
    >
      <div className="grid items-center gap-4 sm:grid-cols-2 sm:gap-6">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--accent)]">
            <img src="/badge/laurel-dark.png" alt="" className="h-6 w-auto" />
            {t("buildOfTheWeek")}
          </p>
          <h2 id="build-of-the-week-title" className="mt-2 text-xl font-extrabold tracking-tight text-white sm:text-2xl">
            {featuredBuild.name}
          </h2>
          <p className="mt-1.5 max-w-sm text-pretty text-sm leading-relaxed text-[var(--text-dim)]">
            {t("buildOfTheWeekDescription")}
          </p>
          <a
            href={safeHref(featuredBuild.url)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-xs font-extrabold text-black hover:brightness-110 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            {t("buildOfTheWeekVisit")} <ArrowUpRight size={14} aria-hidden="true" />
          </a>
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
          className="inline-flex min-h-8 items-center gap-1 rounded text-xs text-[var(--text-dim)] hover:text-white focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          {t("buildOfTheWeekSponsor")} <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
