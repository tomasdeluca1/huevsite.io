"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Share2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { XIcon } from "@/components/share/XIcon";
import { useShare } from "@/components/share/useShare";
import type { ShareChannel, SharePayload } from "@/lib/share-utils";

type Props = SharePayload & {
  /** Nombre accesible del botón, con qué se comparte. */
  label: string;
  /** Contenido del botón. Sin esto va solo el ícono. */
  children?: ReactNode;
  className?: string;
  align?: "left" | "right";
  onShare?: (channel: ShareChannel) => void;
};

const ITEM =
  "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold text-white/80 transition-colors hover:bg-white/[0.06] hover:text-white active:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]";

/**
 * Un solo botón para lugares angostos. En celular abre la hoja nativa; si no hay,
 * o si la persona la cierra, muestra el menú con copiar y X.
 */
export function ShareMenu({ url, text, title, label, children, className = "", align = "right", onShare }: Props) {
  const t = useTranslations("shared.shareActions");
  const { copyState, copy, canNative, shareNative, xHref, onX } = useShare({ url, text, title }, onShare);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const copyLabel = copyState === "copied" ? t("copied") : copyState === "failed" ? t("copyFailed") : t("copyLink");

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const onTrigger = async () => {
    if (open) return setOpen(false);
    if (canNative && (await shareNative()) === "shared") return;
    setOpen(true);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={onTrigger}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={label}
        title={children ? undefined : label}
        className={className}
      >
        {children ?? <Share2 size={16} aria-hidden />}
      </button>
      {open && (
        <div
          id={panelId}
          role="group"
          aria-label={label}
          className={`absolute top-full z-50 mt-2 w-52 rounded-2xl border border-[var(--border-bright)] bg-[var(--surface2)] p-1.5 text-left shadow-2xl ${align === "right" ? "right-0" : "left-0"}`}
        >
          <button type="button" onClick={copy} className={`${ITEM} ${copyState === "copied" ? "!text-[var(--accent)]" : ""}`}>
            {copyState === "copied" ? <Check size={16} aria-hidden /> : copyState === "failed" ? <X size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
            {copyLabel}
          </button>
          <a href={xHref} target="_blank" rel="noopener noreferrer" onClick={onX} className={ITEM}>
            <XIcon size={15} />
            {t("shareOnX")}
          </a>
        </div>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {copyState === "idle" ? "" : copyLabel}
      </span>
    </div>
  );
}
