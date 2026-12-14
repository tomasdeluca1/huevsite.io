"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import type { CheckoutAttribution } from "@/lib/checkout-attribution";
import { rememberCheckoutAttribution } from "@/lib/checkout-browser";
import { checkoutLoginPath, checkoutPath, type CheckoutPlan, type HeroVariant } from "@/lib/checkout-intent";
import type { FounderOffer } from "@/lib/founder-offer";
import { trackEvent } from "@/lib/track";

/**
 * Los 3 tiers (Free / Pro / Founder) como bloque reusable, fuente única de verdad
 * para la landing (#precios) y la página dedicada /precios.
 *
 * El contenedor (grid) lo pone el padre, así la landing puede envolverlo en motion.
 */
export function PricingTiers({
  loggedIn,
  attribution,
  ab,
  founderOffer,
}: {
  loggedIn: boolean;
  attribution?: CheckoutAttribution | null;
  ab?: HeroVariant | null;
  /** Precio, checkout y estado de cupo, resueltos en el server. */
  founderOffer: FounderOffer;
}) {
  const t = useTranslations("pricing");
  useEffect(() => rememberCheckoutAttribution(attribution), [attribution]);
  const paidHref = (plan: CheckoutPlan) => loggedIn
    ? checkoutPath(plan, attribution, ab)
    : checkoutLoginPath(plan, attribution, ab);
  const trackTier = (tier: "free" | "pro" | "founder") =>
    trackEvent("landing_pricing_click", { tier, loggedIn, ab: ab ?? "none" });

  return (
    <>
      {/* FREE */}
      <div className="flex flex-col bg-white/[0.025] border border-white/8 rounded-[1.6rem] p-7 md:p-8">
        <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-[var(--text-muted)] mb-3 block">{t("freeLabel")}</span>
        <div className="flex items-baseline gap-1 mb-1">
          <span className="text-5xl font-black text-white">$0</span>
        </div>
        <p className="text-xs text-[var(--text-muted)] mb-8">{t("freeSubtitle")}</p>
        <ul className="space-y-3 text-left mb-8 flex-1">
          {[t("freeFeature1"), t("freeFeature2"), t("freeFeature3"), t("freeFeature4")].map(item => (
            <li key={item} className="flex items-start gap-3 text-sm text-[var(--text-dim)]">
              <Check size={14} className="text-[var(--text-muted)] shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <Link
          href={loggedIn ? "/dashboard" : "/login"}
          onClick={() => trackTier("free")}
          className="btn btn-ghost w-full !py-4 !rounded-2xl text-center justify-center"
        >
          {loggedIn ? t("freeCtaUser") : t("freeCtaGuest")}
        </Link>
      </div>

      {/* PRO — highlighted */}
      <div className="relative flex flex-col overflow-hidden rounded-[1.6rem] border border-[rgba(200,255,0,0.45)] bg-[rgba(200,255,0,0.04)] p-7 shadow-[0_0_60px_-20px_rgba(200,255,0,0.35)] md:p-8">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-[var(--accent)]/10 blur-[100px] rounded-full opacity-60 pointer-events-none" />
        <div className="relative z-10 flex flex-col h-full">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-[var(--accent)]">{t("proLabel")}</span>
            <span className="text-[9px] bg-[var(--accent)] text-black px-2 py-0.5 rounded font-black uppercase tracking-wider">{t("proBadge")}</span>
          </div>
          <div className="flex items-baseline gap-1 mb-1">
            <span className="text-5xl font-black text-white">$9</span>
            <span className="text-sm font-mono text-[var(--text-muted)]">{t("proPriceUnit")}</span>
          </div>
          <p className="text-xs text-[var(--text-muted)] mb-8">{t("proSubtitle")}</p>
          <ul className="space-y-3 text-left mb-8 flex-1">
            {[
              t("proFeature1"), t("proFeature2"), t("proFeature3"), t("proFeature4"),
              t("proFeature5"), t("proFeature6"), t("proFeature7"), t("proFeature8"),
            ].map(item => (
              <li key={item} className="flex items-start gap-3 text-sm text-[var(--text-dim)]">
                <Check size={14} className="text-[var(--accent)] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <a
            href={paidHref("pro")}
            onClick={() => trackTier("pro")}
            className="btn btn-accent w-full !py-4 !text-base !font-bold !rounded-2xl text-center justify-center"
          >
            {loggedIn ? t("proCtaUser") : t("proCtaGuest")}
          </a>
          <p className="mt-4 text-[9px] font-mono text-[var(--text-muted)] uppercase tracking-widest opacity-40 text-center">{t("proCancelNote")}</p>
        </div>
      </div>

      {/* FOUNDER — one-time / lifetime */}
      <div className="flex flex-col bg-white/[0.025] border border-white/8 rounded-[1.6rem] p-7 md:p-8">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-[var(--text-muted)]">{t("founderLabel")}</span>
          <span className="text-[9px] border border-white/15 text-[var(--text-dim)] px-2 py-0.5 rounded font-black uppercase tracking-wider">{t("founderBadge")}</span>
        </div>
        <div className="flex items-baseline gap-1 mb-1">
          <span className="text-5xl font-black text-white">{`$${founderOffer.price}`}</span>
          <span className="text-sm font-mono text-[var(--text-muted)]">{t("founderPriceUnit")}</span>
        </div>
        {founderOffer.remaining > 0 && (
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest text-[var(--accent)] w-fit">
            {t("founderSeatsLeft", { n: founderOffer.remaining })}
          </div>
        )}
        {founderOffer.remaining === 0 && (
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest text-[var(--text-dim)] w-fit">
            {t("founderCapFull")}
          </div>
        )}
        <p className="text-xs text-[var(--text-muted)] mb-8">{t("founderSubtitle")}</p>
        <ul className="space-y-3 text-left mb-8 flex-1">
          {[t("founderFeature1"), t("founderFeature2"), t("founderFeature3"), t("founderFeature4")].map(item => (
            <li key={item} className="flex items-start gap-3 text-sm text-[var(--text-dim)]">
              <Check size={14} className="text-[var(--accent)] shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        {founderOffer.soldOut || !founderOffer.checkoutUrl ? (
          <button
            disabled
            className="btn btn-ghost w-full !py-4 !rounded-2xl text-center justify-center opacity-40 cursor-not-allowed"
          >
            {founderOffer.soldOut ? t("founderSoldOut") : t("founderCtaSoon")}
          </button>
        ) : (
          <a
            href={paidHref("founder")}
            onClick={() => trackTier("founder")}
            className="btn btn-ghost w-full !py-4 !rounded-2xl text-center justify-center"
          >
            {t("founderCta")}
          </a>
        )}
      </div>
    </>
  );
}
