"use client";

import { Copy, Linkedin, Check, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { XIcon } from "@/components/share/XIcon";
import { useShare } from "@/components/share/useShare";
import { linkedInShareUrl } from "@/lib/share-utils";

interface ShareButtonsProps {
  url: string;
  title: string;
}

export function ShareButtons({ url, title }: ShareButtonsProps) {
  const t = useTranslations("blogUi");
  const tShare = useTranslations("shared.shareActions");
  const { copyState, copy, canNative, shareNative, xHref } = useShare({ url, text: title, title });
  const copied = copyState === "copied";
  const status = copied ? tShare("copied") : copyState === "failed" ? tShare("copyFailed") : "";
  const button =
    "inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-dim)] transition-colors hover:bg-[var(--surface2)] hover:text-white active:border-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]";

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="mr-2 text-sm font-medium text-[var(--text-muted)]">{t("shareLabel")}</span>
      <a href={xHref} target="_blank" rel="noopener noreferrer" className={button} aria-label={t("shareOnTwitter")}>
        <XIcon size={15} />
      </a>
      <a href={linkedInShareUrl(url)} target="_blank" rel="noopener noreferrer" className={button} aria-label={t("shareOnLinkedin")}>
        <Linkedin className="h-4 w-4" aria-hidden />
      </a>
      <button
        type="button"
        onClick={copy}
        className={`${button} ${copied ? "!border-[var(--accent)]/50 !text-[var(--accent)]" : ""}`}
        aria-label={t("copyLink")}
        title={t("copyLink")}
      >
        {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
      </button>
      {canNative && (
        <button
          type="button"
          onClick={async () => {
            if ((await shareNative()) === "failed") await copy();
          }}
          className={button}
          aria-label={tShare("more")}
        >
          <Share2 className="h-4 w-4" aria-hidden />
        </button>
      )}
      <span role="status" aria-live="polite" className="text-xs font-semibold text-[var(--accent)]">
        {status}
      </span>
    </div>
  );
}
