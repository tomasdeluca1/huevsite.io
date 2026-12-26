"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight } from "lucide-react";
import { CrossPromoLink } from "@/components/promo/CrossPromoLink";
import { TOMAS_AVATAR_URL, TOMAS_PROJECTS, TOMAS_USERNAME } from "@/lib/creator";
import { crossPromoHref, familyHref } from "@/lib/cross-promo";
import type { Locale } from "@/lib/locale";

const PLACEMENT = "creator_strip" as const;

function hostOf(url: string): string {
  return new URL(url).host.replace(/^www\./, "");
}

/**
 * Right under the hero: who builds huevsite (name and nickname) and every
 * project of his at a glance. It's what people land on from the NFC card.
 */
export function CreatorStrip() {
  const t = useTranslations("landing");
  const locale = useLocale();
  const lang: Locale = locale === "en" ? "en" : "es";

  return (
    <section aria-labelledby="creator-strip-title" className="px-[var(--section-x)] pt-8 md:pt-12">
      <div className="mx-auto max-w-[1100px] rounded-[1.75rem] border border-white/10 bg-[var(--surface)] p-5 sm:p-8">
        <Link href={`/${TOMAS_USERNAME}`} className="group flex items-center gap-4">
          {/* plain img: avatar is webp; the landing renders avatars without next/image */}
          <img
            src={TOMAS_AVATAR_URL}
            alt="Tomás Deluca"
            width={64}
            height={64}
            className="h-14 w-14 shrink-0 rounded-full border-2 border-[var(--accent)]/40 object-cover sm:h-16 sm:w-16"
          />
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)]">
              {t("creatorEyebrow")}
            </p>
            <h2
              id="creator-strip-title"
              className="text-balance text-[clamp(22px,3vw,30px)] font-bold leading-[1.1] tracking-[-0.03em] text-white"
            >
              Tomás <span className="text-[var(--accent)]">“Huevo”</span> Deluca
            </h2>
            <p className="mt-1 font-mono text-[12px] text-[var(--text-dim)]">
              <span className="text-white/80 group-hover:underline">@{TOMAS_USERNAME}</span>
              <span className="text-white/20"> · </span>
              {t("creatorRole")}
            </p>
          </div>
        </Link>

        <h3 className="mt-6 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
          {t("creatorProjectsLabel", { count: TOMAS_PROJECTS.length })}
        </h3>
        <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {TOMAS_PROJECTS.map((project) => {
            const body = (
              <>
                <span className="flex items-start justify-between gap-2">
                  <span className="font-bold leading-tight text-white">{project.name}</span>
                  {project.current ? (
                    <span className="shrink-0 rounded-full bg-[var(--accent)]/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-[var(--accent)]">
                      {t("creatorHere")}
                    </span>
                  ) : (
                    <ArrowUpRight size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-white/30 transition-colors group-hover:text-[var(--accent)]" />
                  )}
                </span>
                <span className="mt-1.5 line-clamp-2 text-xs leading-snug text-[var(--text-dim)]">{project.blurb[lang]}</span>
                <span className="mt-auto pt-2 font-mono text-[10px] text-[var(--text-muted)]">{hostOf(project.url)}</span>
              </>
            );
            const cardClass =
              "group flex h-full min-h-[112px] flex-col rounded-2xl border p-3.5 transition-colors";
            return (
              <li key={project.name} className="min-w-0">
                {project.current ? (
                  <div className={`${cardClass} border-[var(--accent)]/30 bg-[var(--accent)]/[0.04]`}>{body}</div>
                ) : (
                  <CrossPromoLink
                    href={familyHref(project.url)}
                    target={hostOf(project.url)}
                    placement={PLACEMENT}
                    className={`${cardClass} border-white/[0.07] bg-white/[0.02] hover:border-[var(--accent)]/40`}
                  >
                    {body}
                  </CrossPromoLink>
                )}
              </li>
            );
          })}
          {/* Ocupa lo que queda de la última fila, para no dejar celdas vacías. */}
          <li className="col-span-2 min-w-0 sm:col-span-3 lg:col-span-2">
            <CrossPromoLink
              href={crossPromoHref("productos")}
              target="productos"
              placement={PLACEMENT}
              className="group flex h-full min-h-[112px] flex-col items-start justify-center gap-1 rounded-2xl border border-dashed border-white/10 p-3.5 text-sm font-medium text-[var(--text-dim)] transition-colors hover:border-[var(--accent)]/40 hover:text-white"
            >
              {t("creatorSeeAll")}
              <span className="font-mono text-[10px] text-[var(--text-muted)]">huevsite.com</span>
            </CrossPromoLink>
          </li>
        </ul>
      </div>
    </section>
  );
}
