"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { buildLemonCheckoutUrl, withCheckoutSuccess } from "@/lib/lemon-checkout-url";
import type { CheckoutAttribution } from "@/lib/checkout-attribution";
import type { FounderOffer } from "@/lib/founder-offer";
import { trackEvent } from "@/lib/track";
import { FREE_TRIAL_DAYS } from "@/lib/pro-trial";
import { YEARLY_PRO_PRICE, yearlyCheckoutPath } from "@/lib/pro-yearly";
import type { LandingTestimonial } from "@/lib/testimonial-service";
import type { PricingUser } from "@/lib/pricing-user";

// Appendea un query string (sin ? ni & inicial) a una URL, respetando si ya tiene ?.
function appendQuery(url: string, qs?: string): string {
  if (!qs) return url;
  return `${url}${url.includes("?") ? "&" : "?"}${qs}`;
}

/**
 * Los 3 tiers (Free / Pro / Founder) como bloque reusable, fuente única de verdad
 * para la landing (#precios) y la página dedicada /precios.
 *
 * Identidad en el checkout: si hay usuario, los botones de pago llevan user_id+email
 * (el webhook de Lemon Squeezy mapea la compra). Si NO hay usuario, NO mandamos a un
 * checkout anónimo (rompía el mapeo): mandamos a /login?next=<loginNext> para que,
 * al volver logueado, el botón ya cargue la identidad.
 *
 * El contenedor (grid) lo pone el padre, así la landing puede envolverlo en motion.
 */
export function PricingTiers({
  user,
  loginNext = "/precios",
  utm,
  attribution,
  founderOffer,
  yearlyAvailable,
  testimonial,
  builderCount,
  showAlreadyProNotice = false,
}: {
  user: PricingUser | null;
  loginNext?: string;
  /** Query string de UTMs (sin ? inicial), p.ej. "utm_source=email&utm_campaign=somos-200". */
  utm?: string;
  /** Mismos UTMs (y ref) para mandarlos como custom data de Lemon, no como query suelta. */
  attribution?: CheckoutAttribution | null;
  /** Precio, checkout y estado de cupo, resueltos en el server. */
  founderOffer: FounderOffer;
  yearlyAvailable: boolean;
  testimonial?: Pick<LandingTestimonial, "name" | "quote">;
  builderCount?: number;
  showAlreadyProNotice?: boolean;
}) {
  const t = useTranslations("pricing");
  const hasPaidPro = user?.proCheckoutStatus === "subscribed" || user?.proCheckoutStatus === "lifetime";
  const canStartCheckout = !user || user.proCheckoutStatus === "eligible";
  const canClaimFreeTrial = !user || user.canClaimFreeTrial;
  // Deslogueado: volvemos a la misma página CON los UTMs, así tras loguearse el
  // checkout ya los arrastra. Logueado: van directo a la URL de Lemon.
  const nextTarget = appendQuery(loginNext, utm);
  const loginHref = `/login?next=${encodeURIComponent(nextTarget)}`;
  const proHref = user
    ? withCheckoutSuccess(buildLemonCheckoutUrl(user.id, user.email, undefined, attribution), "pro", 9)
    : loginHref;
  const yearlyPath = yearlyCheckoutPath(attribution ?? {});
  const yearlyHref = user ? yearlyPath : `/login?next=${encodeURIComponent(yearlyPath)}`;
  const trialHref = user ? "/dashboard" : "/login?next=%2Fdashboard";
  const founderHref = user && founderOffer.checkoutUrl
    ? withCheckoutSuccess(
        buildLemonCheckoutUrl(user.id, user.email, founderOffer.checkoutUrl, attribution),
        "founder",
        founderOffer.price
      )
    : loginHref;
  const trackTier = (tier: "free" | "pro" | "founder", interval?: "month" | "year") =>
    trackEvent("landing_pricing_click", { tier, loggedIn: !!user?.id, ...(interval ? { interval } : {}) });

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
          href={user ? "/dashboard" : "/login"}
          onClick={() => trackTier("free")}
          className="btn btn-ghost w-full !py-4 !rounded-2xl text-center justify-center"
        >
          {user ? t("freeCtaUser") : t("freeCtaGuest")}
        </Link>
      </div>

      {/* PRO — highlighted */}
      <div id="pro" className="relative flex scroll-mt-8 flex-col overflow-hidden rounded-[1.6rem] border border-[rgba(200,255,0,0.45)] bg-[rgba(200,255,0,0.04)] p-7 shadow-[0_0_60px_-20px_rgba(200,255,0,0.35)] md:p-8">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-[var(--accent)]/10 blur-[100px] rounded-full opacity-60 pointer-events-none" />
        <div className="relative z-10 flex flex-col h-full">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-[var(--accent)]">{t("proLabel")}</span>
            <span className="text-[9px] bg-[var(--accent)] text-black px-2 py-0.5 rounded font-black uppercase tracking-wider">{t("proBadge")}</span>
          </div>
          <p className="text-sm text-[var(--text-dim)] mb-5">{t("proSubtitle")}</p>
          {showAlreadyProNotice && (
            <p role="status" className="mb-4 rounded-xl border border-white/15 px-3 py-2 text-sm text-white">
              {t("proAlreadySubscribedNotice")}
            </p>
          )}
          <Link href={canClaimFreeTrial ? trialHref : "/dashboard"} className="btn btn-accent w-full !rounded-2xl !py-3 justify-center text-center">
            {canClaimFreeTrial ? t("proTrialCta", { days: FREE_TRIAL_DAYS }) : t("proDashboardCta")}
          </Link>
          {canClaimFreeTrial || hasPaidPro ? (
            <p className="mt-2 mb-6 text-center text-xs text-[var(--text-dim)]">{t(hasPaidPro ? "proAlreadySubscribed" : "proTrialNote")}</p>
          ) : <div className="mb-6" />}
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
          {canStartCheckout ? <>
            <div className="space-y-2">
              <a href={proHref} onClick={() => trackTier("pro", "month")} className="flex items-center justify-between gap-2 rounded-xl border border-white/15 px-3 py-3 text-sm hover:border-[var(--accent)]">
                <span className="font-bold">{t("proMonthlyName")}</span>
                <span className="whitespace-nowrap font-mono text-xs text-[var(--text-dim)]">$9 {t("proPriceUnit")}</span>
              </a>
              {yearlyAvailable && (
                <a href={yearlyHref} onClick={() => trackTier("pro", "year")} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/35 bg-[var(--accent)]/5 px-3 py-3 text-sm hover:border-[var(--accent)]">
                  <span className="flex flex-col gap-0.5 font-bold">
                    {t("proYearlyName")}
                    <span className="text-xs font-medium text-[var(--accent)]">{t("proYearlySavings", { savings: 9 * 12 - YEARLY_PRO_PRICE })}</span>
                  </span>
                  <span className="whitespace-nowrap font-mono text-xs text-[var(--text-dim)]">${YEARLY_PRO_PRICE} {t("proYearlyPriceUnit")}</span>
                </a>
              )}
            </div>
            <p className="mt-3 text-xs text-[var(--text-dim)] text-center">{t("proCancelNote")}</p>
          </> : !hasPaidPro && (
            <p className="text-xs text-[var(--text-dim)] text-center">{t("proCheckoutUnavailable")}</p>
          )}
          {testimonial ? (
            <figure className="mt-5 border-t border-white/10 pt-4 text-xs leading-relaxed">
              <blockquote className="text-[var(--text-dim)]">“{testimonial.quote}”</blockquote>
              <figcaption className="mt-1.5 font-semibold text-white">{testimonial.name}</figcaption>
            </figure>
          ) : Boolean(builderCount) && (
            <p className="mt-5 border-t border-white/10 pt-4 text-center text-xs text-[var(--text-dim)]">{t("proCommunityProof", { count: builderCount })}</p>
          )}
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
        {/* Founder batch: live scarcity (never renders a made-up number — the
            count comes from profiles.is_lifetime via getFounderSeats). */}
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
          <Link
            href={founderHref}
            onClick={() => trackTier("founder")}
            className="btn btn-ghost w-full !py-4 !rounded-2xl text-center justify-center"
          >
            {t("founderCta")}
          </Link>
        )}
      </div>
    </>
  );
}
