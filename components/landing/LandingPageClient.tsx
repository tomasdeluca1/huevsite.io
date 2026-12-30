"use client";

import { ReactNode, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import { useTranslations, useLocale } from "next-intl";
import LocaleToggle from "@/components/LocaleToggle";
import { DiscoveryHeader } from "@/components/discovery/DiscoveryHeader";
import { CommunityValue } from "@/components/landing/CommunityValue";
import { CommunityWallHero } from "@/components/landing/CommunityWallHero";
import { CommunityProof } from "@/components/landing/CommunityProof";
import { CreatorStrip } from "@/components/landing/CreatorStrip";
import type { CommunityWall } from "@/lib/community-wall";
import { BuilderSpotlightCard } from "@/components/landing/BuilderSpotlightCard";
import { supabase } from "@/lib/supabase";
import { PricingTiers } from "@/components/landing/PricingTiers";
import { Reveal } from "@/components/landing/Reveal";
import { TestimonialsWall } from "@/components/landing/TestimonialsWall";
import { User } from "@supabase/supabase-js";
import { Activity, Compass, PlusCircle, Layout, Check, BookOpen, Globe, ArrowRight, Sparkles, LayoutGrid, Eye, ChevronDown, X } from "lucide-react";
import type { LandingTestimonial } from "@/lib/testimonial-service";
import type { Faq } from "@/lib/faq-service";
import type { NetworkPulse, WinnerHistoryItem } from "@/lib/showcase-service";
import { trackEvent, HERO_VARIANT_KEY } from "@/lib/track";
import type { FounderOffer } from "@/lib/founder-offer";
import type { PricingUser } from "@/lib/pricing-user";
import type { CheckoutAttribution } from "@/lib/checkout-attribution";
import { rememberCheckoutAttribution } from "@/lib/checkout-browser";
import { Logo } from "@/components/brand/Logo";
import { HuevsiteFamily } from "@/components/seo/HuevsiteFamily";
import { SponsoredSlot } from "@/components/sponsors/SponsoredSlot";
import { sponsorForPlacement } from "@/lib/sponsors";
import { referralHref } from "@/lib/cross-promo";
import { withOutboundUtm } from "@/lib/outbound-utm";
import { STUDIO_URL } from "@/lib/creator";
import { AEO_FAQ, mergeFaqs } from "@/lib/aeo-faq";
import type { Locale } from "@/lib/locale";
import { HuevSpinner } from "@/components/ui/HuevLoader";

interface LandingPageClientProps {
  showcaseData: any;
  testimonials?: LandingTestimonial[];
  faqs?: Faq[];
  founderVideoUrl?: string;
  founderQuote?: string;
  activeThisWeek?: number;
  networkPulse?: NetworkPulse;
  /** A/B: sticky hero-headline variant, assigned server-side (app/page.tsx). */
  heroAbVariant?: HeroAbVariant;
  /** Oferta Founder vigente. */
  founderOffer: FounderOffer;
  yearlyAvailable: boolean;
  pricingUser: PricingUser | null;
  attribution?: CheckoutAttribution | null;
  /** El muro del hero: fotos de la comunidad, los más activos primero. */
  communityWall?: CommunityWall;
  /** Builders de la Semana, el más reciente primero. */
  winners?: WinnerHistoryItem[];
  /** Proyectos visibles en perfiles. */
  projectCount?: number;
}

/** Hero copy in use. Travels in the landing events next to the A/B dimension. */
const HERO_VARIANT = "social";

/** T1 experiment: identity-challenge (control) vs outcome-focused. */
export type HeroAbVariant = "identity" | "outcome";

const footerLink = "inline-flex min-h-[44px] items-center font-mono text-xs text-[var(--text-muted)] underline-offset-4 hover:text-white hover:underline";

/** Fondo oscuro para el texto chico del hero, que cae sobre las fotos del muro. Los márgenes negativos compensan el padding: no mueve nada. */
const heroBacking = "-mx-2.5 -my-1 rounded-xl bg-[#050505]/85 px-2.5 py-1 backdrop-blur-sm";

export default function LandingPageClient({ showcaseData, testimonials = [], faqs = [], founderVideoUrl = "", founderQuote = "", activeThisWeek = 0, networkPulse, heroAbVariant = "identity", founderOffer, yearlyAvailable, pricingUser, attribution, communityWall = { total: 0, builders: [] }, winners = [], projectCount = 0 }: LandingPageClientProps) {
  const t = useTranslations("landing");
  const tNav = useTranslations("nav");
  const tFooter = useTranslations("footer");
  const locale = useLocale();
  // Format numbers with the ACTIVE locale explicitly. Bare `.toLocaleString()`
  // uses the runtime default locale, which differs between the Node server
  // ("1.635") and the browser ("1635"), causing a hydration mismatch.
  const fmtNum = (n: number) => n.toLocaleString(locale === "en" ? "en-US" : "es-AR");
  const [user, setUser] = useState<User | null>(null);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const lang: Locale = locale === "en" ? "en" : "es";
  const aeo = AEO_FAQ[lang];
  const faqItems = mergeFaqs(
    lang,
    faqs.map((faq) => ({ question: faq.question, answer: faq.answer })),
  );
  const [claimInput, setClaimInput] = useState("");
  const [claimStatus, setClaimStatus] = useState<"idle" | "checking" | "available" | "taken" | "invalid" | "error">("idle");
  const [claimSuggestions, setClaimSuggestions] = useState<string[]>([]);

  const heroProfiles = useMemo(() => {
    if (!showcaseData) return [];
    const transformUser = (rawUser: any) => {
      if (!rawUser) return null;
      const transformedBlocks = (rawUser.blocks || []).map((block: any) => {
        const { id, type, order, col_span, row_span, visible, ...cleanData } = block.data || {};
        return {
          id: block.id, type: block.type, order: block.order,
          col_span: block.col_span || col_span || 1,
          row_span: block.row_span || row_span || 1,
          visible: block.visible, ...cleanData,
        };
      });
      return { ...rawUser, blocks: transformedBlocks };
    };
    if (showcaseData.randoms?.length > 0) {
      return showcaseData.randoms.map((r: any) => transformUser(r)).filter(Boolean);
    }
    if (showcaseData.winners?.length > 0) {
      return showcaseData.winners.map((w: any) => transformUser(w.user)).filter(Boolean);
    }
    return [];
  }, [showcaseData]);

  const rich = {
    accent: (chunks: ReactNode) => <span className="accent">{chunks}</span>,
  };
  const buildHref = user ? "/dashboard" : "/login";
  const buildLabel = user ? t("heroDashboardCta") : t("heroBuildCta");
  const normalizedClaim = claimInput.trim().toLowerCase();
  const claimPath = normalizedClaim ? `/onboarding?claim=${encodeURIComponent(normalizedClaim)}` : "/onboarding";
  const claimHref = user ? claimPath : `/login?next=${encodeURIComponent(claimPath)}`;
  // Every landing event carries the A/B dimension so any funnel metric can be
  // split by variant in umami without per-callsite plumbing.
  const trackLandingEvent = (eventName: string, payload: Record<string, any>) => {
    trackEvent(eventName, { ab: heroAbVariant, ...payload });
  };

  const submitClaim = () => {
    if (claimStatus !== "available") return;
    window.localStorage.setItem("huevsite_pending_claim", normalizedClaim);
    trackLandingEvent("landing_claim_submit", { variant: HERO_VARIANT, username: normalizedClaim });
    window.location.href = claimHref;
  };

  useEffect(() => rememberCheckoutAttribution(attribution), [attribution]);

  useEffect(() => {
    const checkUser = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      setUser(session?.user ?? null);
    };
    checkUser();

    // Subscribe to auth changes to ensure UI updates when user is logged in
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    // Si caemos en /?code=... (por error de config de Supabase), redirigimos al callback
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const code = urlParams.get("code");
      if (code) {
        window.location.href = `/auth/callback?code=${code}`;
      }

      // Persist the server-assigned A/B variant so every future visit (SSR reads
      // the cookie) and downstream funnel event (localStorage) sees the same one.
      document.cookie = `${HERO_VARIANT_KEY}=${heroAbVariant}; path=/; max-age=${60 * 60 * 24 * 180}; SameSite=Lax`;
      try {
        window.localStorage.setItem(HERO_VARIANT_KEY, heroAbVariant);
      } catch { /* storage unavailable */ }

      trackLandingEvent("landing_hero_seen", { variant: HERO_VARIANT });
    }

    // Scroll stop detection - simplified to show for everyone
    let scrollTimeout: NodeJS.Timeout;
    const handleScroll = () => {
      // Siempre lo ocultamos al movernos para evitar ruido
      setShowMobileNav(false);
      clearTimeout(scrollTimeout);

      // Lo mostramos al frenar el scroll
      scrollTimeout = setTimeout(() => {
        setShowMobileNav(true);
      }, 400);
    };

    // Mostrarlo inicialmente si estamos quietos
    setShowMobileNav(true);

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      subscription.unsubscribe();
      window.removeEventListener("scroll", handleScroll);
      clearTimeout(scrollTimeout);
    };
  }, []);

  useEffect(() => {
    if (normalizedClaim.length === 0) {
      setClaimStatus("idle");
      setClaimSuggestions([]);
      return;
    }

    if (!/^[a-z0-9_]{3,20}$/.test(normalizedClaim)) {
      setClaimStatus("invalid");
      setClaimSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        setClaimStatus("checking");
        const response = await fetch(`/api/username/check?u=${encodeURIComponent(normalizedClaim)}`, {
          signal: controller.signal,
        });
        const data = await response.json();

        if (data.available) {
          setClaimStatus("available");
          setClaimSuggestions([]);
        } else {
          setClaimStatus("taken");
          setClaimSuggestions(data.suggestions || []);
        }
        // Availability rate of what visitors actually type — if "taken"
        // dominates, the suggestion chips become the conversion-critical path.
        trackLandingEvent("landing_claim_check", { result: data.available ? "available" : "taken" });
      } catch (error: any) {
        if (error?.name === "AbortError") return;
        setClaimStatus("error");
        setClaimSuggestions([]);
      }
    }, 350);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [normalizedClaim]);

  return (
    <MotionConfig reducedMotion="user">
    <div className="landing landing-home">
      {/* NAV — same header component, but tabs hidden so it doesn't compete with the hero */}
      <DiscoveryHeader currentUserId={user?.id ?? null} hideTabs />

      {/* MOBILE FLOATING NAV */}
      <AnimatePresence>
        {showMobileNav && (
          <motion.div
            initial={{ opacity: 0, y: 20, x: "-50%", scale: 0.95 }}
            animate={{ opacity: 1, y: 0, x: "-50%", scale: 1 }}
            exit={{ opacity: 0, y: 20, x: "-50%", scale: 0.95 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="lg:hidden fixed bottom-8 left-1/2 z-[100] w-[90%] max-w-[400px]"
          >
            <div className="bg-black/80 backdrop-blur-xl border border-white/10 rounded-full p-2 flex items-center justify-between shadow-2xl">
              <Link href="/feed" className="flex-1 flex flex-col items-center gap-1 py-1.5 text-[var(--text-dim)] hover:text-[var(--accent)] transition-colors">
                <Activity size={18} />
                <span className="text-[9px] font-bold uppercase tracking-tighter">{tNav("feed")}</span>
              </Link>
              <Link href="/explore" className="flex-1 flex flex-col items-center gap-1 py-1.5 text-[var(--text-dim)] hover:text-[var(--accent)] transition-colors">
                <Compass size={18} />
                <span className="text-[9px] font-bold uppercase tracking-tighter">{tNav("explore")}</span>
              </Link>
              <Link href="/blog" className="flex-1 flex flex-col items-center gap-1 py-1.5 text-[var(--text-dim)] hover:text-[var(--accent)] transition-colors">
                <BookOpen size={18} />
                <span className="text-[9px] font-bold uppercase tracking-tighter">{tNav("blog")}</span>
              </Link>
              <Link href={user ? "/dashboard" : "/login"} className="flex-1 flex flex-col items-center gap-1 py-1.5 text-[var(--accent)] transition-colors">
                {user ? <Layout size={18} /> : <PlusCircle size={18} />}
                <span className="text-[9px] font-bold uppercase tracking-tighter">{user ? tNav("myHuevsite") : tNav("create")}</span>
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HERO — el muro de la comunidad, como la imagen al compartir la home */}
      <CommunityWallHero
        builders={communityWall.builders}
        onBuilderClick={(username) => trackLandingEvent("landing_wall_click", { username })}
      >
        <div className={`${heroBacking} flex items-center gap-2 font-mono text-[12px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]`}>
          <span className="h-[7px] w-[7px] rounded-full bg-[var(--accent)] shadow-[0_0_10px_var(--accent)]" />
          {t("wallEyebrow")}
        </div>
        <h1 className="text-balance text-[clamp(38px,6.6vw,76px)] font-extrabold leading-[0.98] tracking-[-0.045em] text-white">
          {communityWall.total > 0
            ? t.rich("wallTitle", { count: fmtNum(communityWall.total), accent: (chunks) => <span className="text-[var(--accent)]">{chunks}</span> })
            : t("wallTitleFallback")}
        </h1>
        <p className="max-w-[460px] text-balance text-base leading-relaxed text-[var(--text-dim)] sm:text-lg">
          {t("wallDescription")}
        </p>

        {/* Insignia oficial de Premios Tech.La 2026: tal cual la mandaron (sin cambiar colores ni proporciones). */}
        <a
          href={withOutboundUtm("https://www.premiostech.la/", { medium: "referral", campaign: "premios_techla", content: "landing_badge" })}
          target="_blank"
          rel="noopener noreferrer"
          className="-my-1.5 block rounded-sm py-1.5"
          onClick={() => trackLandingEvent("landing_techla_click", {})}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/premios/techla-2026-nominado-comunidad.png"
            alt="Nominado a Premios Tech.La 2026, categoría Comunidad"
            width={3328}
            height={512}
            className="h-8 w-auto md:h-10"
            loading="eager"
          />
        </a>

        {user && (
          <div className="flex flex-wrap items-center justify-center gap-3.5">
            <Link
              href={buildHref}
              className="btn btn-accent !px-8 !py-4 !text-base"
              onClick={() => trackLandingEvent("landing_hero_primary_click", { variant: HERO_VARIANT, href: buildHref })}
            >
              {buildLabel}
            </Link>
            <Link
              href="/explore"
              className="btn btn-ghost !px-6 !py-4 !text-sm"
              onClick={() => trackLandingEvent("landing_hero_secondary_click", { variant: HERO_VARIANT, href: "/explore" })}
            >
              {t("heroSocialSecondary")}
            </Link>
          </div>
        )}

        {!user && (
          <div className="mx-auto flex w-full max-w-[440px] flex-col items-center gap-1.5">
            <div
              className={`flex w-full items-center overflow-hidden rounded-2xl border bg-[#0e0e0f]/95 focus-within:ring-2 focus-within:ring-[rgba(200,255,0,0.6)] ${
                claimStatus === "available"
                  ? "border-[rgba(200,255,0,0.5)]"
                  : claimStatus === "taken" || claimStatus === "invalid"
                  ? "border-red-400/40"
                  : "border-white/15"
              }`}
            >
              <span className="shrink-0 select-none py-3 pl-3.5 font-mono text-sm text-[var(--text-muted)] sm:pl-4">huevsite.io/</span>
              <input
                value={claimInput}
                onChange={(e) => setClaimInput(e.target.value.replace(/[^a-zA-Z0-9_]/g, "").toLowerCase())}
                onKeyDown={(e) => { if (e.key === "Enter") submitClaim(); }}
                placeholder={t("claimPlaceholder")}
                maxLength={20}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-label={t("claimAriaLabel")}
                aria-describedby="claim-status"
                className="min-w-0 flex-1 bg-transparent py-3 pr-1 font-mono text-base text-white outline-none placeholder:text-white/45 sm:text-sm"
              />
              <span className="flex w-5 shrink-0 items-center justify-center">
                {claimStatus === "checking" && <HuevSpinner size={14} className="text-white/40" />}
                {claimStatus === "available" && <Check size={14} className="text-[var(--accent)]" />}
                {(claimStatus === "taken" || claimStatus === "invalid") && <X size={14} className="text-red-400" />}
              </span>
              <button
                type="button"
                onClick={submitClaim}
                disabled={claimStatus !== "available"}
                className="press m-1.5 min-h-[44px] shrink-0 whitespace-nowrap rounded-[10px] bg-[var(--accent)] px-3.5 text-sm font-bold text-black hover:bg-[#d4ff1a] disabled:cursor-not-allowed disabled:bg-[#2b3310] disabled:text-[var(--accent)] sm:px-4"
              >
                {t("claimButton")}
              </button>
            </div>
            {/* La confianza y los errores comparten lugar, para que el hero se mueva lo menos posible. */}
            <div id="claim-status" aria-live="polite" className="flex min-h-[24px] flex-wrap items-center justify-center gap-1.5 font-mono text-xs text-[var(--text-dim)]">
              {claimStatus === "invalid" ? (
                <span className={`${heroBacking} text-red-300`}>{t("claimInvalid")}</span>
              ) : claimStatus === "taken" ? (
                <>
                  <span className={`${heroBacking} text-red-300`}>{t("claimTaken")}</span>
                  {claimSuggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => {
                        setClaimInput(suggestion);
                        trackLandingEvent("landing_claim_suggestion_click", { variant: HERO_VARIANT, suggestion });
                      }}
                      className="press min-h-[44px] rounded-full border border-white/15 bg-[#0e0e0f] px-3.5 text-[var(--text-dim)] hover:border-[rgba(200,255,0,0.5)] hover:text-white"
                    >
                      {suggestion}
                    </button>
                  ))}
                </>
              ) : (
                <span className={heroBacking}>{t("claimTrustLine")}</span>
              )}
            </div>
            <Link
              href="/explore"
              onClick={() => trackLandingEvent("landing_hero_secondary_click", { variant: HERO_VARIANT, href: "/explore" })}
              className="group inline-flex min-h-[44px] items-center rounded-lg px-2 text-sm font-medium text-white hover:text-[var(--accent)]"
            >
              <span className={`${heroBacking} inline-flex items-center gap-1.5`}>
                {t("heroSocialSecondary")}
                <ArrowRight size={14} aria-hidden="true" className="lift-arrow" />
              </span>
            </Link>
          </div>
        )}
      </CommunityWallHero>

      {/* QUIÉN LO HACE: nombre, apodo, sus palabras y todos sus proyectos apenas
          bajás del hero. Es donde cae la gente que escanea el NFC de Tomás. */}
      <Reveal>
        <CreatorStrip founderVideoUrl={founderVideoUrl} founderQuote={founderQuote} />
      </Reveal>

      {/* Las cifras reales de la comunidad se muestran una sola vez, acá. */}
      <Reveal>
        <CommunityProof
          totalBuilders={communityWall.total}
          projectCount={projectCount}
          activeThisWeek={activeThisWeek}
          testimonials={testimonials}
        />
      </Reveal>

      {/* QUÉ ES Y CÓMO FUNCIONA: la definición y los 3 pasos. La preview de la
          derecha es BuilderSpotlightCard con blocks reales de showcaseData,
          nunca copy inventado: si no hay builders con blocks válidos, el
          componente no renderiza nada. */}
      <section style={{ padding: 'var(--section-y) var(--section-x) 0' }}>
        <div className={`mx-auto grid max-w-[1100px] grid-cols-1 items-center gap-10 ${heroProfiles.length > 0 ? "lg:grid-cols-2 lg:gap-14" : ""}`}>
          <div className={heroProfiles.length > 0 ? "" : "mx-auto max-w-2xl"}>
            <Reveal>
              <div className="section-label">{t("howLabel")}</div>
              <h2 className="section-title">{t.rich("howTitle", rich)}</h2>
              <p data-speakable className="section-sub !max-w-[540px]">{t("definition")}</p>
            </Reveal>

            <ol className="mt-8 flex flex-col gap-5">
              {[
                { icon: Sparkles, title: t("howStep1Title"), desc: t("howStep1Desc") },
                { icon: LayoutGrid, title: t("howStep2Title"), desc: t("howStep2Desc") },
                { icon: Globe, title: t("howStep3Title"), desc: t("howStep3Desc") },
              ].map(({ icon: Icon, title, desc }, i) => (
                <li key={title}>
                  <Reveal delay={i * 70} className="flex items-start gap-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[rgba(200,255,0,0.1)] text-[var(--accent)]">
                      <Icon size={16} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold tracking-tight text-white"><span className="tabular-nums">{i + 1}.</span> {title}</h3>
                      <p className="mt-0.5 text-sm leading-6 text-[var(--text-dim)]">{desc}</p>
                    </div>
                  </Reveal>
                </li>
              ))}
            </ol>

            <Reveal className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
              <Link
                href={buildHref}
                onClick={() => trackLandingEvent("landing_how_primary_click", { href: buildHref })}
                className="btn btn-accent !px-7 !py-3.5 !text-base"
              >
                {buildLabel}
              </Link>
              <Link
                href="/explore"
                onClick={() => trackLandingEvent("landing_how_secondary_click", { href: "/explore" })}
                className="btn btn-ghost !px-6 !py-3.5 !text-sm"
              >
                {t("howSecondaryCta")}
              </Link>
            </Reveal>
          </div>

          {heroProfiles.length > 0 && (
            <Reveal className="mx-auto w-full max-w-[440px] lg:mx-0 lg:ml-auto">
              <div className="hpp-badge mb-3">
                <Eye size={12} aria-hidden="true" />
                {t("howPreviewBadge")}
              </div>
              <BuilderSpotlightCard builders={heroProfiles} />
            </Reveal>
          )}
        </div>
      </section>

      {/* SLOT PATROCINADO — después de explicar cómo funciona, antes de la prueba social.
          Sin sponsor activo no queda ni el espaciado. */}
      {sponsorForPlacement("landing_mid") && (
        <div className="px-[var(--section-x)] pt-[var(--section-y)]">
          <div className="mx-auto max-w-[1100px]">
            <SponsoredSlot placement="landing_mid" />
          </div>
        </div>
      )}

      {/* LA COMUNIDAD TE DA: por qué existe huevsite, el Builder de la Semana y
          las entradas a Builders Hunt, Explorar y Ranking. */}
      <CommunityValue
        builders={communityWall.builders}
        winners={winners}
        networkPulse={networkPulse}
        loggedIn={!!user}
        onTrack={(event, payload) => trackLandingEvent(event, payload ?? {})}
      />

      {/* LO QUE DICEN LOS BUILDERS: la pizarra y una fila de citas. */}
      {testimonials.length > 0 && <TestimonialsWall testimonials={testimonials} />}

      {/* PRECIOS: lo que suma Pro ya está en la lista de cada plan. */}
      <section id="precios" className="scroll-mt-8" style={{ padding: 'var(--section-y) var(--section-x) 0' }}>
        <div className="mx-auto flex max-w-[1100px] flex-col gap-10">
          <Reveal className="mx-auto max-w-[720px] text-center">
            <div className="section-label">{t("proPricingLabelClean")}</div>
            <h2 className="section-title">{t("proTitlePrefix")} <span className="accent">{t("proTitleAccent")}</span></h2>
            <p className="section-sub mx-auto max-w-[540px]">{t("proSub")}</p>
          </Reveal>
          <Reveal className="grid items-stretch gap-4 md:grid-cols-3">
            <PricingTiers
              user={pricingUser}
              attribution={attribution}
              ab={heroAbVariant}
              founderOffer={founderOffer}
              yearlyAvailable={yearlyAvailable}
              // La primera cita ya está en CommunityProof.
              testimonial={testimonials[1]}
              builderCount={communityWall.total}
            />
          </Reveal>
        </div>
      </section>

      {/* FAQ — answers stay in the HTML (details/summary) so crawlers and
          answer engines read them without running the click handler. */}
      <section id="preguntas" className="scroll-mt-8" style={{ padding: 'var(--section-y) var(--section-x)' }}>
        <div style={{ maxWidth: '760px', margin: '0 auto' }}>
          <Reveal className="text-center">
            <div className="section-label">{aeo.label}</div>
            <h2 className="section-title">{aeo.title}</h2>
          </Reveal>
          <Reveal className="mt-8 divide-y divide-white/10 border-y border-white/10">
            {faqItems.map((faq) => (
              <details
                key={faq.question}
                className="group"
                onToggle={(event) => {
                  if ((event.currentTarget as HTMLDetailsElement).open) {
                    trackLandingEvent("landing_faq_open", { question: faq.question });
                  }
                }}
              >
                <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-4 text-white/90 hover:text-white [&::-webkit-details-marker]:hidden">
                  <span className="text-base font-bold">{faq.question}</span>
                  <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-[var(--text-muted)] transition-transform duration-200 ease-out group-open:rotate-180 group-hover:text-white motion-reduce:transition-none" />
                </summary>
                <p className="faq-answer max-w-[65ch] pb-6 text-[15px] leading-relaxed text-[var(--text-dim)]">{faq.answer}</p>
              </details>
            ))}
          </Reveal>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="final-cta-section">
        <Reveal className="final-cta-inner">
          <h2 className="final-cta-title">
            {t("finalCtaTitleLine1")}<br /><span className="text-[var(--accent)]">{t("finalCtaTitleLine2")}</span>
          </h2>
          <p className="final-cta-sub">
            {t("finalCtaSubLine1")}<br />{t("finalCtaSubLine2")}
          </p>
          <div className="final-cta-actions">
            <Link
              href={buildHref}
              onClick={() => trackLandingEvent("landing_final_cta_click", { href: buildHref })}
              className="btn btn-accent !px-10 !py-4 !text-[17px]"
            >
              {user ? t("finalCtaUserButton") : t("finalCtaGuestButton")}
            </Link>
            {!user && (
              <Link href="/explore" className="btn btn-ghost !px-7 !py-4 !text-[15px]">
                {t("finalCtaSecondary")}
              </Link>
            )}
          </div>
          <div className="final-cta-meta">
            <span>{t("finalCtaMetaNoCard")}</span>
            <span className="final-cta-dot">·</span>
            <span>{t("finalCtaMetaReady")}</span>
            <span className="final-cta-dot">·</span>
            <span>{t("finalCtaMetaByBuilders")}</span>
          </div>
        </Reveal>
      </section>

      <HuevsiteFamily />

      {/* FOOTER */}
      <footer className="!items-start gap-8">
        <div className="flex flex-col gap-1">
          <Logo className="h-6 w-auto self-start" />
          <p className="text-[13px] text-[var(--text-muted)]">
            {tFooter("tagline")}{' '}
            <a href={referralHref(STUDIO_URL)} target="_blank" rel="noopener noreferrer" className="underline decoration-white/25 underline-offset-2 hover:text-white">
              Huevsite Studio
            </a>
            .
          </p>
        </div>
        {/* div y no <nav>: globals.css le da a todo <nav> el estilo de barra fija. */}
        <div className="flex max-w-[640px] flex-col gap-1 md:items-end">
          <div role="navigation" aria-label={t("definitionNavLabel")} className="flex flex-wrap gap-x-5 md:justify-end">
            <Link href="/feed" className={footerLink}>{t("linkHunt")}</Link>
            <Link href="/explore" className={footerLink}>{t("linkExplore")}</Link>
            <Link href="/leaderboard" className={footerLink}>{t("linkRanking")}</Link>
            <Link href="/builders" className={footerLink}>{t("linkDirectory")}</Link>
            <Link href="/precios" className={footerLink}>{t("linkPricing")}</Link>
            <Link href="/linktree" className={footerLink}>{t("linkLinktree")}</Link>
            <Link href="/blog" className={footerLink}>{tFooter("blog")}</Link>
            <Link href="/mcp" className={footerLink}>{tFooter("agents")}</Link>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 md:justify-end">
            <a href="https://x.com/i/communities/2026312282527932637" target="_blank" rel="noopener noreferrer" className={footerLink}>X Community</a>
            <a href="https://discord.gg/qE4CWG6D" target="_blank" rel="noopener noreferrer" className={footerLink}>Discord Community</a>
            <a href="https://github.com/tomasdeluca1" target="_blank" rel="noopener noreferrer" className={footerLink}>GitHub</a>
            <Link href="/privacy" className={footerLink}>{tFooter("privacy")}</Link>
            <Link href="/terms" className={footerLink}>{tFooter("terms")}</Link>
            <LocaleToggle />
          </div>
        </div>
      </footer>
    </div>
    </MotionConfig>
  );
}
