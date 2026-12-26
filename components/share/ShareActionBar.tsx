"use client";

import { Check, Copy, Share2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { XIcon } from "@/components/share/XIcon";
import { useShare } from "@/components/share/useShare";
import type { ShareChannel, SharePayload } from "@/lib/share-utils";

type Props = SharePayload & {
  onShare?: (channel: ShareChannel) => void;
  className?: string;
};

const ACTION =
  "inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs font-bold text-white/80 transition-colors hover:border-white/25 hover:text-white active:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]";

/** Copiar link, X y, en celular, la hoja nativa. Todas las opciones a la vista. */
export function ShareActionBar({ url, text, title, onShare, className = "" }: Props) {
  const t = useTranslations("shared.shareActions");
  const { copyState, copy, canNative, shareNative, xHref, onX } = useShare({ url, text, title }, onShare);
  const copyLabel = copyState === "copied" ? t("copied") : copyState === "failed" ? t("copyFailed") : t("copyLink");

  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      <button type="button" onClick={copy} className={`${ACTION} ${copyState === "copied" ? "!border-[var(--accent)]/50 !text-[var(--accent)]" : ""}`}>
        {copyState === "copied" ? <Check size={15} aria-hidden /> : copyState === "failed" ? <X size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
        {copyLabel}
      </button>
      <a href={xHref} target="_blank" rel="noopener noreferrer" onClick={onX} className={ACTION}>
        <XIcon size={14} />
        {t("shareOnX")}
      </a>
      {canNative && (
        <button
          type="button"
          // Si cancela no hacemos nada: copiar y X siguen a la vista. Si la hoja falla, copiamos.
          onClick={async () => {
            if ((await shareNative()) === "failed") await copy();
          }}
          className={ACTION}
        >
          <Share2 size={15} aria-hidden />
          {t("more")}
        </button>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {copyState === "idle" ? "" : copyLabel}
      </span>
    </div>
  );
}
