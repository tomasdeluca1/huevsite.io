"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { LogIn } from "lucide-react";
import LocaleToggle from "@/components/LocaleToggle";
import { Logo } from "@/components/brand/Logo";
import { FOCUS_RING } from "@/components/ui/classes";
import { activeDiscoverySection, DISCOVERY_SECTIONS } from "@/lib/discovery-nav";

// Uniform side gutter for ALL product headers — matches the discovery content
// container so every page's header lines up the same way.
const SHELL = "max-w-[1440px] mx-auto w-full px-6 md:px-10";

// useLayoutEffect avisa en el server; ahí no hay nada que medir.
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

// Dónde quedó el indicador en la página anterior. Cada página monta su propio
// header (y /explore pasa antes por su loader), así que un layoutId de
// framer-motion no llega de una a otra: la posición vive en el módulo.
const lastIndicator: Record<"mobile" | "desktop", { left: number; width: number } | null> = { mobile: null, desktop: null };

/**
 * Las tres tabs. El indicador ya sale del server en su lugar y, si se puede, se
 * desliza desde la tab anterior: sin JS o con prefers-reduced-motion queda quieto.
 */
function DiscoveryTabs({ layout }: { layout: "mobile" | "desktop" }) {
  const t = useTranslations("discovery");
  const active = activeDiscoverySection(usePathname() || "");
  const indicator = useRef<HTMLSpanElement>(null);

  useBrowserLayoutEffect(() => {
    const el = indicator.current;
    const tab = el?.parentElement;
    // Ancho 0: es la versión que este breakpoint esconde.
    if (!el || !tab?.offsetWidth) return;
    const from = lastIndicator[layout];
    const to = { left: tab.offsetLeft, width: tab.offsetWidth };
    lastIndicator[layout] = to;
    if (!from || from.left === to.left || !el.animate) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const slide = el.animate(
      [{ transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` }, { transform: "none" }],
      { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    return () => slide.cancel();
  }, [active, layout]);

  return (
    <nav
      aria-label={t("navLabel")}
      className={`relative isolate z-0 gap-1 rounded-2xl border border-white/10 bg-[var(--surface)] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-none ${
        layout === "mobile" ? "grid w-full grid-cols-[auto_auto_auto] justify-stretch" : "flex"
      }`}
    >
      {DISCOVERY_SECTIONS.map(({ id, href, nameKey, icon: Icon }) => (
        <Link
          key={id}
          href={href}
          aria-current={active === id ? "page" : undefined}
          className={`group/tab relative inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl font-[family-name:var(--font-display)] text-[13px] font-extrabold tracking-tight ${
            layout === "mobile" ? "px-1.5" : "px-2.5 lg:min-h-9 lg:px-4 xl:px-5"
          } ${FOCUS_RING} ${active === id ? "text-black" : "text-white/65 hover:bg-white/[0.06] hover:text-white active:bg-white/[0.1]"}`}
        >
          {active === id && (
            <span
              ref={indicator}
              aria-hidden
              className="absolute inset-0 -z-10 origin-left rounded-xl bg-[var(--accent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_4px_16px_rgba(200,255,0,0.18)]"
            />
          )}
          <Icon
            size={14}
            aria-hidden
            className="shrink-0 max-[359px]:hidden motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover/tab:-translate-y-0.5"
          />
          {t(nameKey)}
        </Link>
      ))}
    </nav>
  );
}

/**
 * Unified top bar for the discovery family (/feed, /explore, /leaderboard):
 * logo (left) · section tabs (center) · locale + My huevsite (right).
 * Replaces each page's own nav + the old standalone DiscoveryNav.
 */
export function DiscoveryHeader({
  currentUserId,
  username,
  hideTabs = false,
  pinned = false,
}: {
  currentUserId?: string | null;
  username?: string | null;
  /** Landing: hide the product section tabs so the header doesn't compete with the hero. */
  hideTabs?: boolean;
  /** Fijo arriba en desktop, con el alto que la página define en --header-h. */
  pinned?: boolean;
}) {
  const tn = useTranslations("nav");
  const pathname = usePathname() || "";

  // Context-aware right CTA: logged-out → build; on dashboard → view profile;
  // elsewhere (logged-in) → dashboard.
  const onDashboard = pathname.startsWith("/dashboard");
  const cta = !currentUserId
    ? { href: "/login", label: tn("buildCta") }
    : onDashboard && username
    ? { href: `/${username}`, label: tn("myProfile") }
    : { href: "/dashboard", label: tn("dashboard") };
  // Entre md y lg las tabs comparten fila con todo lo demás: deslogueado, el
  // login queda en ícono y el CTA en una palabra. En celulares angostos, el CTA también.
  const compact = !hideTabs && !currentUserId;

  return (
    <header
      className={`border-b border-[var(--border)] ${
        pinned ? "lg:sticky lg:top-0 lg:z-50 lg:h-[var(--header-h)] lg:bg-[#050505]/90 lg:backdrop-blur-xl" : ""
      }`}
    >
      <div className={`${SHELL} flex items-center justify-between gap-4 py-5`}>
        <Link href="/" className={`shrink-0 rounded-md ${FOCUS_RING}`}>
          <Logo className="h-6 w-auto" />
        </Link>
        {!hideTabs && <div className="hidden md:block"><DiscoveryTabs layout="desktop" /></div>}
        <div className="flex items-center gap-2 shrink-0">
          <LocaleToggle />
          {/* Logged-out: an explicit login affordance next to the build CTA, so
              returning users can reach /login even before the session hydrates
              (the CTA alone reads as "build", not "log in"). */}
          {!currentUserId && (
            <Link
              href="/login"
              className={`hidden min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-xl px-2 font-[family-name:var(--font-display)] text-[13px] font-bold text-white/65 hover:text-white sm:inline-flex lg:min-h-9 ${FOCUS_RING}`}
            >
              {compact && <LogIn size={17} aria-hidden className="hidden md:max-lg:block" />}
              <span className={compact ? "md:max-lg:sr-only" : ""}>{tn("login")}</span>
            </Link>
          )}
          <Link
            href={cta.href}
            className={`btn btn-accent min-h-11 !rounded-xl !px-4 !py-2 !text-xs lg:min-h-9 ${FOCUS_RING}`}
          >
            {compact ? (
              <>
                <span className="max-[429px]:hidden md:max-lg:hidden">{cta.label}</span>
                <span className="hidden max-[429px]:inline md:max-lg:inline">{tn("create")}</span>
              </>
            ) : cta.label}
          </Link>
        </div>
      </div>
      {/* Mobile: tabs on their own full-width row */}
      {!hideTabs && <div className={`md:hidden ${SHELL} pb-3`}><DiscoveryTabs layout="mobile" /></div>}
    </header>
  );
}
