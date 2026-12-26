"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { useTranslations } from "next-intl";
import { LayoutGrid, Rocket, RotateCcw, Smartphone, X } from "lucide-react";
import { FOCUS_RING, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/ui/classes";
import { useDialog } from "@/components/ui/useDialog";
import { getContrastColor } from "@/lib/profile-types";
import { useKeyboardInset } from "./useKeyboardInset";

export const BOARD_NAME_MAX = 40;

interface Props {
  accentColor: string;
  /** Solo con Pro: el board elegido, para publicarlo y ponerle nombre. */
  board?: {
    name: string;
    defaultName: string;
    published: boolean;
    publishing: boolean;
    onPublish: () => void;
    onRename: (name: string) => Promise<boolean>;
  };
  /** Falta en el formato Links, que no tiene grilla. */
  view?: { mode: "desktop" | "mobile"; onChange: (mode: "desktop" | "mobile") => void };
  /** Solo si el celular tiene orden propio. */
  onResetMobileOrder?: () => void;
  onSubmitBuild: () => void;
  onClose: () => void;
}

const ROW = `flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-bold text-white/85 transition-colors hover:bg-white/[0.06] hover:text-white active:bg-white/[0.12] ${FOCUS_RING}`;

// Las acciones del board que no hacen falta todo el tiempo. En el celular sube desde
// abajo; en escritorio es un diálogo chico. Montar solo mientras está abierto.
export function BoardOptionsSheet({ accentColor, board, view, onResetMobileOrder, onSubmitBuild, onClose }: Props) {
  const t = useTranslations("dashboard");
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const nameId = useId();
  const inset = useKeyboardInset();
  const [name, setName] = useState(board?.name ?? "");
  const [saving, setSaving] = useState(false);
  useDialog(ref, onClose);

  const then = (action: () => void) => () => { onClose(); action(); };
  const rename = async (event: FormEvent) => {
    event.preventDefault();
    if (!board || saving) return;
    setSaving(true);
    const ok = await board.onRename(name.trim());
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-[220] flex items-end justify-center md:items-center md:p-4" style={{ paddingBottom: inset || undefined }}>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="custom-scrollbar relative flex max-h-[85dvh] w-full flex-col gap-4 overflow-y-auto rounded-t-3xl border-t border-white/10 bg-[#0b0b0c] p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] outline-none md:max-w-sm md:rounded-3xl md:border md:p-5"
      >
        <div className="flex items-center justify-between gap-3 pl-1">
          <h2 id={titleId} className="min-w-0 truncate text-[17px] font-extrabold tracking-tight text-white">{board ? board.name : t("boardOptions.title")}</h2>
          <button type="button" onClick={onClose} aria-label={t("boardOptions.close")} className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white active:bg-white/[0.12] ${FOCUS_RING}`}>
            <X size={18} aria-hidden />
          </button>
        </div>

        {board && (
          <>
            <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-pretty text-sm leading-relaxed text-white/70">{board.published ? t("boardOptions.isLive") : t("boardOptions.isNotLive")}</p>
              {!board.published && (
                <button type="button" onClick={board.onPublish} disabled={board.publishing} className={PRIMARY_BUTTON} style={{ color: getContrastColor(accentColor) }}>
                  {board.publishing ? t("page.publishing") : t("page.publishThisBoard")}
                </button>
              )}
            </div>
            <form onSubmit={rename} className="flex flex-col gap-1.5">
              <label htmlFor={nameId} className="pl-1 text-[13px] font-bold text-white/70">{t("boardOptions.nameLabel")}</label>
              <div className="flex gap-2">
                <input
                  id={nameId}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={board.defaultName}
                  maxLength={BOARD_NAME_MAX}
                  autoComplete="off"
                  className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-black/40 px-3 text-base text-white placeholder:text-white/45 focus:border-[var(--accent)] focus:outline-none"
                />
                <button type="submit" disabled={saving || name.trim() === board.name} className={`${SECONDARY_BUTTON} shrink-0 !px-4`}>
                  {saving ? t("shell.saving") : t("boardOptions.saveName")}
                </button>
              </div>
            </form>
          </>
        )}

        <div className={`flex flex-col ${onResetMobileOrder ? "" : "md:hidden"}`}>
          {view && (
            <button type="button" onClick={then(() => view.onChange(view.mode === "mobile" ? "desktop" : "mobile"))} className={`${ROW} md:hidden`}>
              {view.mode === "mobile" ? <LayoutGrid size={18} aria-hidden /> : <Smartphone size={18} aria-hidden />}
              {view.mode === "mobile" ? t("boardOptions.openGrid") : t("boardOptions.openMobile")}
            </button>
          )}
          {onResetMobileOrder && (
            <button type="button" onClick={then(onResetMobileOrder)} className={ROW}>
              <RotateCcw size={18} aria-hidden className="shrink-0" /> {t("page.mobileReset")}
            </button>
          )}
          <button type="button" onClick={then(onSubmitBuild)} className={`${ROW} md:hidden`}>
            <Rocket size={18} aria-hidden /> {t("submitBuild.cta")}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
