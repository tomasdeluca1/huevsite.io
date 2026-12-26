"use client";

import { useLocale } from "next-intl";
import { ArrowRight } from "lucide-react";
import { CrossPromoLink } from "@/components/promo/CrossPromoLink";
import type { Locale } from "@/lib/locale";
import {
  sponsorForPlacement,
  sponsorHref,
  type SponsorPlacement,
  type SponsoredVariant,
} from "@/lib/sponsors";

type Props = {
  placement: SponsorPlacement;
  /** banner: wide row. inline: stacked card for narrow columns. compact: discreet dashboard row. */
  variant?: SponsoredVariant;
  className?: string;
};

/**
 * Reusable sponsored slot. Content, brand and destination come from
 * lib/sponsors.ts, so a new sponsor is a config entry, not a new component.
 * The whole card is the link; clicks are tracked with the placement.
 * With no active sponsor it renders nothing: spacing goes in className, or in a
 * parent wrapper gated with sponsorForPlacement.
 */
export function SponsoredSlot({ placement, variant = "banner", className = "" }: Props) {
  const locale = (useLocale() === "en" ? "en" : "es") as Locale;
  const sponsor = sponsorForPlacement(placement);
  if (!sponsor) return null;

  const copy = sponsor.copy[locale];
  const href = sponsorHref(sponsor, placement);
  const headingId = `sponsored-${placement}-heading`;

  const cta = (
    <span
      className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-[14px] font-extrabold text-black transition-[filter,transform] duration-200 group-hover:brightness-110 group-active:brightness-95 motion-safe:group-active:scale-[0.98] ${
        variant === "banner" ? "w-full sm:w-auto" : "w-full"
      }`}
    >
      {copy.cta}
      <ArrowRight
        size={16}
        aria-hidden="true"
        className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:translate-x-0.5"
      />
    </span>
  );

  const brand = (
    <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--accent)]">
      {copy.brand}
    </p>
  );

  return (
    <aside
      aria-labelledby={headingId}
      data-sponsored-slot={placement}
      className={`min-w-0 ${className}`}
    >
      <CrossPromoLink
        href={href}
        target={sponsor.id}
        placement={`sponsor_${placement}`}
        className={`group block min-w-0 rounded-[var(--radius-xl,1.5rem)] border border-[var(--border)] bg-[var(--surface)] transition-colors duration-200 hover:border-[var(--accent)]/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
          variant === "compact" ? "p-4 sm:p-5" : "p-6 sm:p-7"
        }`}
      >
        {variant === "banner" ? (
          <span className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between md:gap-8">
            <span className="block min-w-0 md:max-w-[640px]">
              {brand}
              <span
                id={headingId}
                role="heading"
                aria-level={2}
                className="mt-2 block text-balance text-[clamp(19px,2.4vw,24px)] font-extrabold leading-snug tracking-tight text-white"
              >
                {copy.title}
              </span>
              <span className="mt-2 block text-pretty text-sm leading-relaxed text-[var(--text-dim)]">
                {copy.body}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-stretch gap-2 md:items-end">
              {cta}
              <span className="text-center text-xs text-[var(--text-muted)] md:text-right">{copy.note}</span>
            </span>
          </span>
        ) : (
          <span className="flex flex-col gap-4">
            <span className="block min-w-0">
              {brand}
              <span
                id={headingId}
                role="heading"
                aria-level={2}
                className={`mt-2 block text-balance font-extrabold leading-snug tracking-tight text-white ${
                  variant === "compact" ? "text-[16px]" : "text-[19px]"
                }`}
              >
                {copy.title}
              </span>
              {variant !== "compact" && (
                <span className="mt-2 block text-pretty text-sm leading-relaxed text-[var(--text-dim)]">
                  {copy.body}
                </span>
              )}
            </span>
            <span className="flex flex-col items-stretch gap-2">
              {cta}
              <span className="text-center text-xs text-[var(--text-muted)]">{copy.note}</span>
            </span>
          </span>
        )}
      </CrossPromoLink>
    </aside>
  );
}
