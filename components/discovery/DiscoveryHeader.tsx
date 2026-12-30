"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Rocket, Compass, Trophy } from "lucide-react";
import LocaleToggle from "@/components/LocaleToggle";
import { Logo } from "@/components/brand/Logo";
import { FOCUS_RING } from "@/components/ui/classes";

const TABS = [
  { href: "/feed", key: "navBuildersHunt", icon: Rocket },
  { href: "/explore", key: "navExplore", icon: Compass },
  { href: "/leaderboard", key: "navRanking", icon: Trophy },
] as const;

/**
 * Unified top bar for the discovery family (/feed, /explore, /leaderboard):
 * logo (left) · section tabs (center) · locale + My huevsite (right).
 * Replaces each page's own nav + the old standalone DiscoveryNav.
 * `maxWidthClass` should match the page's content container so the bar and the
 * content share the same left gutter.
 */
// Uniform side gutter for ALL product headers — matches the discovery content
// container so every page's header lines up the same way.
const SHELL = "max-w-[1440px] mx-auto w-full px-6 md:px-10";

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
  const t = useTranslations("discovery");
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

  const tabs = (mobile: boolean) => (
    <nav
      className={`items-center rounded-2xl border border-white/10 bg-white/[0.03] p-1 ${
        mobile ? "grid w-full grid-cols-[auto_auto_auto] gap-1" : "flex gap-1"
      }`}
    >
      {TABS.map(({ href, key, icon: Icon }) => {
        const active = href === "/feed" ? pathname === "/feed" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`inline-flex min-w-0 items-center justify-center gap-1.5 rounded-xl font-black uppercase transition-colors ${
              mobile ? "min-h-11 px-1.5 text-[11px]" : "min-h-9 px-3 text-[11px] tracking-wider lg:px-4 lg:tracking-widest"
            } ${FOCUS_RING} ${active ? "bg-[var(--accent)] text-black" : "text-[var(--text-muted)] hover:text-white"}`}
          >
            <Icon size={14} className="shrink-0" /> <span className="truncate">{t(key)}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <header
      className={`border-b border-[var(--border)] ${
        pinned ? "lg:sticky lg:top-0 lg:z-50 lg:h-[var(--header-h)] lg:bg-[#050505]/90 lg:backdrop-blur-xl" : ""
      }`}
    >
      <div className={`${SHELL} flex items-center justify-between gap-4 py-5`}>
        <Link href="/" className="-my-2.5 shrink-0 py-2.5">
          <Logo className="h-6 w-auto" />
        </Link>
        {!hideTabs && <div className="hidden md:block">{tabs(false)}</div>}
        <div className="flex items-center gap-2 shrink-0">
          <LocaleToggle />
          {/* Logged-out: an explicit login affordance next to the build CTA, so
              returning users can reach /login even before the session hydrates
              (the CTA alone reads as "build", not "log in"). */}
          {!currentUserId && (
            <Link
              href="/login"
              className="hidden sm:inline-flex whitespace-nowrap text-[11px] font-black uppercase tracking-widest text-[var(--text-muted)] hover:text-white transition-colors px-1"
            >
              {tn("login")}
            </Link>
          )}
          <Link
            href={cta.href}
            className={`btn btn-accent min-h-11 !rounded-xl !px-4 !py-2 !text-xs md:min-h-9 ${FOCUS_RING}`}
          >
            {cta.label}
          </Link>
        </div>
      </div>
      {/* Mobile: tabs on their own full-width row */}
      {!hideTabs && <div className={`md:hidden ${SHELL} pb-3`}>{tabs(true)}</div>}
    </header>
  );
}
