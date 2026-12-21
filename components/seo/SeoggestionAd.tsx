"use client";

import { useTranslations } from "next-intl";
import { ArrowUpRight } from "lucide-react";
import { CrossPromoLink } from "@/components/promo/CrossPromoLink";
import { SEOGGESTION_AD_HREF } from "@/lib/cross-promo";

/**
 * Native ad for Seoggestion. Sits between HuevsiteFamily and the footer;
 * medium=ad on the link so it's measured apart from the organic family links.
 */
export function SeoggestionAd() {
  const t = useTranslations("landing");

  return (
    <section aria-labelledby="seoggestion-ad-heading" className="px-[var(--section-x)] py-8 md:py-10">
      <div className="mx-auto flex max-w-[1100px] flex-col items-start gap-4 rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface)] p-6 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-8">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)]">
            {t("seoggestionAdLabel")}
          </p>
          <h2
            id="seoggestion-ad-heading"
            className="mt-1.5 text-balance text-[clamp(18px,2.4vw,22px)] font-bold leading-snug text-white"
          >
            {t("seoggestionAdTitle")}
          </h2>
          <p className="mt-1.5 max-w-[520px] text-pretty text-sm leading-relaxed text-[var(--text-dim)]">
            {t("seoggestionAdBody")}
          </p>
        </div>
        <CrossPromoLink
          href={SEOGGESTION_AD_HREF}
          target="seoggestion"
          placement="seoggestion_ad"
          className="group inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--accent)]/40 px-5 font-mono text-[13px] font-bold text-[var(--accent)] transition-colors duration-200 hover:border-[var(--accent)] hover:bg-[var(--accent)]/10 active:bg-[var(--accent)]/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          {t("seoggestionAdCta")}
          <ArrowUpRight
            size={14}
            aria-hidden="true"
            className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:translate-x-0.5"
          />
        </CrossPromoLink>
      </div>
    </section>
  );
}
