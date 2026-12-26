"use client";

import { useEffect, useState, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { BarChart3, ExternalLink, Home, LayoutGrid, Lock, Rocket, Settings2, Share2 } from "lucide-react";
import { getContrastColor } from "@/lib/profile-types";
import { Logo } from "@/components/brand/Logo";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { FOCUS_RING } from "@/components/ui/classes";
import { useKeyboardInset } from "./useKeyboardInset";

export type DashboardTab = "home" | "profile" | "stats" | "settings";
export type SaveState = "idle" | "saving" | "saved" | "error";

const TABS: Array<{
  id: DashboardTab;
  desktopKey: "tabHome" | "tabProfile" | "tabStats" | "tabSettings";
  mobileKey: "tabHome" | "tabEdit" | "tabStatsShort" | "tabSettings";
  Icon: typeof LayoutGrid;
}> = [
  { id: "home", desktopKey: "tabHome", mobileKey: "tabHome", Icon: Home },
  { id: "profile", desktopKey: "tabProfile", mobileKey: "tabEdit", Icon: LayoutGrid },
  { id: "stats", desktopKey: "tabStats", mobileKey: "tabStatsShort", Icon: BarChart3 },
  { id: "settings", desktopKey: "tabSettings", mobileKey: "tabSettings", Icon: Settings2 },
];

function SaveStatus({ state }: { state: SaveState }) {
  const t = useTranslations("dashboard.shell");
  if (state === "idle") return null;
  const color = state === "error" ? "bg-red-400" : state === "saving" ? "bg-white/40 animate-pulse" : "bg-[#00FF88]";
  const label = state === "error" ? t("saveError") : state === "saving" ? t("saving") : t("saved");
  return (
    <span role="status" className={`hidden items-center gap-2 font-mono text-[11px] md:flex ${state === "error" ? "text-red-300" : "text-white/45"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${color}`} />
      <span className="hidden xl:inline">{label}</span>
      <span className="sr-only xl:hidden">{label}</span>
    </span>
  );
}

interface BarProps {
  tab: DashboardTab;
  onTab: (tab: DashboardTab) => void;
  statsLocked: boolean;
  saveState: SaveState;
  profilePath: string;
  accentColor: string;
  shareButtonRef: RefObject<HTMLButtonElement>;
  onShare: (opener: HTMLButtonElement) => void;
  onSubmitBuild: () => void;
}

// La barra fija del dashboard. En el celular: logo, ver el perfil público y
// compartir (las secciones van abajo). En escritorio: las pestañas y la URL.
export function DashboardBar({ tab, onTab, statsLocked, saveState, profilePath, accentColor, shareButtonRef, onShare, onSubmitBuild }: BarProps) {
  const t = useTranslations("dashboard.shell");
  const tb = useTranslations("dashboard.submitBuild");
  const ink = getContrastColor(accentColor);
  return (
    <div className="sticky top-0 z-[150] border-b border-white/[0.06] bg-[#050505]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-3 md:h-16 md:gap-3 md:px-8 lg:px-10">
        <button
          type="button"
          onClick={() => onTab("home")}
          className={`grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl px-1 ${FOCUS_RING}`}
          aria-label={t("tabHome")}
        >
          <Logo className="h-5 w-auto self-center" />
        </button>

        <div role="navigation" aria-label={t("tabsLabel")} className="hidden min-w-0 items-center gap-1 overflow-x-auto rounded-2xl border border-white/[0.06] bg-white/[0.03] p-1 md:flex">
          {TABS.map(({ id, desktopKey, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTab(id)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-2 text-[13px] font-bold transition-colors lg:px-4 ${active ? "" : "text-white/50 hover:text-white"}`}
                style={active ? { background: accentColor, color: ink } : undefined}
              >
                <Icon size={15} strokeWidth={2.2} className="hidden lg:block" />
                {t(desktopKey)}
                {id === "stats" && statsLocked && <Lock size={11} className="opacity-60" />}
              </button>
            );
          })}
        </div>

        <div className="flex-1" />
        <SaveStatus state={saveState} />
        <NotificationBell />

        <a
          href={profilePath}
          target="_blank"
          rel="noopener noreferrer"
          className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-[13px] font-bold text-white transition-colors active:bg-white/[0.08] md:hidden ${FOCUS_RING}`}
        >
          <ExternalLink size={15} />
          {t("homeView")}
        </a>
        <a
          href={profilePath}
          target="_blank"
          rel="noopener noreferrer"
          title={t("openProfile")}
          aria-label={t("openProfile")}
          className="hidden min-h-11 min-w-11 place-items-center rounded-xl border border-white/10 text-white/70 transition-colors hover:border-white/20 hover:text-white md:grid lg:hidden"
        >
          <ExternalLink size={16} />
        </a>
        <a
          href={profilePath}
          target="_blank"
          rel="noopener noreferrer"
          title={t("openProfile")}
          className="hidden min-w-0 items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-2 font-mono text-[12px] text-white/70 transition-colors hover:border-white/20 hover:text-white lg:flex"
        >
          <span className="max-w-[220px] truncate">huevsite.io{profilePath}</span>
          <ExternalLink size={12} className="shrink-0 opacity-50" />
        </a>

        {/* En el celular el acceso está en Inicio y en Perfil: en la barra no entra. */}
        <button
          type="button"
          onClick={onSubmitBuild}
          title={tb("cta")}
          aria-label={tb("cta")}
          className="hidden min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/15 px-3 text-[13px] font-bold text-white/85 transition-colors hover:border-white/30 hover:text-white md:flex"
        >
          <Rocket size={15} aria-hidden />
          <span className="hidden xl:inline">{tb("cta")}</span>
        </button>
        <button
          type="button"
          ref={shareButtonRef}
          onClick={(event) => onShare(event.currentTarget)}
          aria-label={t("share")}
          className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl px-3 text-[13px] font-extrabold transition-[filter] hover:brightness-110 active:brightness-90 md:px-4 ${FOCUS_RING}`}
          style={{ background: accentColor, color: ink }}
        >
          <Share2 size={15} strokeWidth={2.4} />
          <span className="hidden min-[400px]:inline md:hidden lg:inline">{t("share")}</span>
        </button>
      </div>
    </div>
  );
}

// En el celular las secciones van abajo, al alcance del pulgar. El aviso de
// guardado flota justo encima para que se vea sin cazar un texto de 11px, y se va
// solo cuando ya guardó: fijo taparía el board. Un error se queda.
export function MobileTabBar({ tab, onTab, statsLocked, accentColor, saveState }: Pick<BarProps, "tab" | "onTab" | "statsLocked" | "accentColor" | "saveState">) {
  const t = useTranslations("dashboard.shell");
  const inset = useKeyboardInset();
  const keyboardOpen = inset > 0;
  const [savedSeen, setSavedSeen] = useState(false);
  useEffect(() => {
    setSavedSeen(false);
    if (saveState !== "saved") return;
    const timer = setTimeout(() => setSavedSeen(true), 2000);
    return () => clearTimeout(timer);
  }, [saveState]);
  const saveLabel = saveState === "error" ? t("saveError") : saveState === "saving" ? t("saving") : t("saved");
  const ink = getContrastColor(accentColor);

  return (
    <>
      {saveState !== "idle" && !savedSeen && !keyboardOpen && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-3 z-[140] flex justify-center md:hidden"
          style={{ bottom: "calc(72px + env(safe-area-inset-bottom, 0px))" }}
        >
          <div
            className={`flex min-h-9 items-center justify-center rounded-full border px-4 text-[13px] font-extrabold shadow-[0_12px_40px_rgba(0,0,0,0.45)] ${
              saveState === "error"
                ? "border-red-400/40 bg-[#3a1212] text-red-100"
                : saveState === "saving"
                  ? "border-white/10 bg-[#141414] text-white"
                  : "border-transparent"
            }`}
            style={saveState === "saved" ? { background: accentColor, color: ink } : undefined}
          >
            {saveLabel}
          </div>
        </div>
      )}
      <div
        role="navigation"
        aria-label={t("tabsLabel")}
        className={`${keyboardOpen ? "hidden" : "fixed"} inset-x-0 bottom-0 z-[150] border-t border-white/[0.08] bg-[#050505]/95 backdrop-blur-xl md:hidden`}
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <div className="grid grid-cols-4">
          {TABS.map(({ id, mobileKey, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTab(id)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[11px] font-bold leading-none transition-colors active:bg-white/[0.06] ${FOCUS_RING} focus-visible:!-outline-offset-2`}
                style={{ color: active ? accentColor : "rgba(255,255,255,0.6)" }}
              >
                <span className="relative">
                  <Icon size={20} strokeWidth={active ? 2.4 : 2} />
                  {id === "stats" && statsLocked && <Lock size={9} className="absolute -right-2.5 -top-1 opacity-70" />}
                  {active && <span className="absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full" style={{ background: accentColor }} />}
                </span>
                {t(mobileKey)}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
