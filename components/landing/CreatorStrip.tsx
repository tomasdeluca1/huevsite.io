"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight } from "lucide-react";
import { CrossPromoLink } from "@/components/promo/CrossPromoLink";
import { STUDIO_URL, TOMAS_AVATAR_URL, TOMAS_PROJECTS, TOMAS_USERNAME } from "@/lib/creator";
import { crossPromoHref, familyHref, referralHref } from "@/lib/cross-promo";
import type { Locale } from "@/lib/locale";
import { toEmbedUrl } from "@/lib/site-settings-service";

const PLACEMENT = "creator_strip" as const;
const bioLink = "text-white underline decoration-white/25 underline-offset-2 hover:decoration-[var(--accent)]";

function hostOf(url: string): string {
  return new URL(url).host.replace(/^www\./, "");
}

interface Props {
  /** Los dos se cargan desde el admin. Sin video se muestra la cita. */
  founderVideoUrl?: string;
  founderQuote?: string;
}

/**
 * Right under the hero: who builds huevsite (name, nickname, his words) and
 * every project of his at a glance. It's what people land on from the NFC card,
 * and the only founder block of the landing.
 */
export function CreatorStrip({ founderVideoUrl = "", founderQuote = "" }: Props) {
  const t = useTranslations("landing");
  const locale = useLocale();
  const lang: Locale = locale === "en" ? "en" : "es";
  const video = founderVideoUrl ? toEmbedUrl(founderVideoUrl) : null;

  return (
    <section id="quien-lo-hizo" aria-labelledby="creator-strip-title" className="scroll-mt-8 px-[var(--section-x)] pt-8 md:pt-12">
      <div className="mx-auto max-w-[1100px] rounded-[1.75rem] border border-white/10 bg-[var(--surface)] p-5 sm:p-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr] lg:items-center lg:gap-12">
          <Link href={`/${TOMAS_USERNAME}`} className="group flex items-center gap-4 rounded-2xl">
            {/* plain img: avatar is webp; the landing renders avatars without next/image */}
            <img
              src={TOMAS_AVATAR_URL}
              alt="Tomás Deluca"
              width={64}
              height={64}
              className="h-14 w-14 shrink-0 rounded-full border-2 border-[rgba(200,255,0,0.4)] object-cover sm:h-16 sm:w-16"
            />
            <div className="min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)]">
                {t("creatorEyebrow")}
              </p>
              <h2
                id="creator-strip-title"
                className="text-[clamp(22px,3vw,30px)] font-bold leading-[1.1] tracking-[-0.03em] text-white"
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

          <div className="min-w-0">
            {video && (video.embed || video.file) ? (
              <div className="aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black">
                {video.file ? (
                  <video src={video.file} controls playsInline className="h-full w-full object-cover" />
                ) : (
                  <iframe
                    src={video.embed!}
                    title={t("founderVideoTitle")}
                    className="h-full w-full"
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                  />
                )}
              </div>
            ) : (
              <p className="text-lg font-medium leading-relaxed text-white">
                {founderQuote
                  ? `“${founderQuote}”`
                  : t.rich("founderQuoteFallback", { accent: (chunks) => <span className="text-[var(--accent)]">{chunks}</span> })}
              </p>
            )}

            <p className="mt-3 text-sm leading-relaxed text-[var(--text-dim)]">
              {t.rich("founderBio", {
                site: (chunks) => (
                  <CrossPromoLink href={crossPromoHref("huevsite")} target="huevsite" placement="founder_bio" rel="author noopener noreferrer" className={bioLink}>{chunks}</CrossPromoLink>
                ),
                profile: (chunks) => <Link href={`/${TOMAS_USERNAME}`} className={bioLink}>{chunks}</Link>,
                studio: (chunks) => (
                  <a href={referralHref(STUDIO_URL)} rel="noopener noreferrer" target="_blank" className={bioLink}>{chunks}</a>
                ),
              })}
            </p>
          </div>
        </div>

        <h3 className="mt-7 border-t border-white/10 pt-5 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
          {t("creatorProjectsLabel", { count: TOMAS_PROJECTS.length })}
        </h3>
        <ul className="mt-2 grid grid-cols-2 gap-x-6 sm:gap-y-2 lg:grid-cols-4">
          {TOMAS_PROJECTS.map((project) => {
            const body = (
              <>
                <span className="flex items-center gap-1.5 text-sm font-bold text-white">
                  {project.name}
                  {!project.current && <ArrowUpRight size={14} aria-hidden="true" className="shrink-0 text-white/50 group-hover:text-[var(--accent)]" />}
                </span>
                {/* En el celular alcanza con el nombre: entran todos de un vistazo. */}
                <span className="mt-0.5 hidden text-pretty text-xs leading-snug text-[var(--text-dim)] sm:block">{project.blurb[lang]}</span>
                {project.current && <span className="font-mono text-[11px] text-[var(--accent)]">{t("creatorHere")}</span>}
              </>
            );
            const cellClass = "group flex h-full min-h-[44px] flex-col justify-center rounded-lg py-1.5 sm:justify-start";
            return (
              <li key={project.name} className="min-w-0">
                {project.current ? (
                  <div className={cellClass}>{body}</div>
                ) : (
                  <CrossPromoLink
                    href={familyHref(project.url)}
                    target={hostOf(project.url)}
                    placement={PLACEMENT}
                    className={cellClass}
                  >
                    {body}
                  </CrossPromoLink>
                )}
              </li>
            );
          })}
          <li className="min-w-0">
            <CrossPromoLink
              href={crossPromoHref("productos")}
              target="productos"
              placement={PLACEMENT}
              className="flex min-h-[44px] items-center text-sm text-[var(--text-dim)] underline-offset-4 hover:text-white hover:underline sm:min-h-0 sm:py-1.5"
            >
              {t("creatorSeeAll")}
            </CrossPromoLink>
          </li>
        </ul>
      </div>
    </section>
  );
}
