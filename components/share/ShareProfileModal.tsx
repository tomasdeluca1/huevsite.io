"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  X, Copy, Check, QrCode, Share2, Mail, MessageCircle,
  Send, Linkedin, Download,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { createPortal } from "react-dom";
import { getContrastColor } from "@/lib/profile-types";
import { XIcon } from "@/components/share/XIcon";
import { useShare } from "@/components/share/useShare";
import { cleanShareUrl, linkedInShareUrl, profileShareUrl, xIntentUrl } from "@/lib/share-utils";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLButtonElement>;
  /** Full URL to share. If omitted, falls back to window.location.href. */
  url?: string;
  username: string;
  displayName?: string;
  accentColor?: string;
  /** Custom message for social intents. */
  message?: string;
  /** If true, fire confetti when the modal opens (e.g. just published). */
  celebrate?: boolean;
}

type ShareTarget = {
  key: string;
  label: string;
  icon: React.ReactNode;
  href: string;
  className: string;
};

export function ShareProfileModal({
  isOpen,
  onClose,
  returnFocusRef,
  url,
  username,
  displayName,
  accentColor = "var(--accent)",
  message,
  celebrate = false,
}: Props) {
  const t = useTranslations('shared');
  const [mounted, setMounted] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const qrDownloadRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!isOpen || !mounted) return;

    const opener = returnFocusRef.current;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [isOpen, mounted, returnFocusRef]);

  useEffect(() => {
    if (!isOpen || !mounted) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;

      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "Tab" && !event.altKey && !event.ctrlKey && !event.metaKey) {
        const dialog = dialogRef.current;
        if (!dialog) return;

        const controls = Array.from(dialog.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]"))
          .filter((control) => showQr || control !== qrDownloadRef.current);
        if (controls.length === 0) return;

        event.preventDefault();
        const activeIndex = controls.findIndex((control) => control === document.activeElement);
        const step = event.shiftKey ? -1 : 1;
        const nextIndex = activeIndex < 0
          ? (event.shiftKey ? controls.length - 1 : 0)
          : (activeIndex + step + controls.length) % controls.length;
        controls[nextIndex].focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, mounted, onClose, showQr]);

  // Resolve the share URL on the client so custom domains work automatically.
  const shareUrl = useMemo(() => {
    if (url) return cleanShareUrl(url);
    if (typeof window !== "undefined") return cleanShareUrl(window.location.href);
    return profileShareUrl(username);
  }, [url, username]);

  const shareText = useMemo(
    () => message || t('share.shareMessage', { name: displayName || "@" + username }),
    [message, displayName, username, t]
  );

  // Fire confetti on open when celebrating.
  useEffect(() => {
    if (!isOpen || !celebrate) return;
    let cancelled = false;
    import("canvas-confetti")
      .then((mod) => {
        if (cancelled) return;
        const confetti = mod.default;
        confetti({ particleCount: 120, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
        setTimeout(() => {
          if (!cancelled) confetti({ particleCount: 60, spread: 100, origin: { y: 0.5 }, disableForReducedMotion: true });
        }, 250);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, celebrate]);

  // Lock scroll while open.
  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  // Reset transient state on close.
  useEffect(() => {
    if (!isOpen) {
      setShowQr(false);
    }
  }, [isOpen]);

  // The modal is the single source of the URL: strip any copy a caller may
  // have embedded in `message`, so platforms that take the URL separately
  // (X, Telegram, LinkedIn) and those that inline it (WhatsApp, email) never
  // end up with the link twice.
  const baseText = shareText.replace(shareUrl, "").replace(/\n{2,}/g, "\n").trim();
  const shareTitle = t('share.profileOnHuevsite', { name: displayName || username });
  const { copyState, copy, canNative, shareNative } = useShare({ url: shareUrl, text: baseText, title: shareTitle });
  const copied = copyState === "copied";
  const tActions = useTranslations('shared.shareActions');
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(baseText);
  const encodedTextWithUrl = encodeURIComponent(baseText ? `${baseText}\n${shareUrl}` : shareUrl);

  const targets: ShareTarget[] = [
    {
      key: "whatsapp",
      label: "WhatsApp",
      icon: <MessageCircle size={18} />,
      href: `https://wa.me/?text=${encodedTextWithUrl}`,
      className: "hover:border-[#25D366]/50 hover:text-[#25D366]",
    },
    {
      key: "twitter",
      label: "X",
      icon: <XIcon size={17} />,
      href: xIntentUrl({ text: baseText, url: shareUrl }),
      className: "hover:border-white/40 hover:text-white",
    },
    {
      key: "telegram",
      label: "Telegram",
      icon: <Send size={18} />,
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
      className: "hover:border-[#2AABEE]/50 hover:text-[#2AABEE]",
    },
    {
      key: "linkedin",
      label: "LinkedIn",
      icon: <Linkedin size={18} />,
      href: linkedInShareUrl(shareUrl),
      className: "hover:border-[#0A66C2]/60 hover:text-[#4593e0]",
    },
    {
      key: "email",
      label: "Email",
      icon: <Mail size={18} />,
      href: `mailto:?subject=${encodeURIComponent(shareTitle)}&body=${encodedTextWithUrl}`,
      className: "hover:border-white/40 hover:text-white",
    },
  ];

  const prettyUrl = shareUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&qzone=1&data=${encodedUrl}`;

  if (!mounted || !isOpen) return null;

  return createPortal(
    <AnimatePresence>
      <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/80 backdrop-blur-md"
          onClick={onClose}
        />
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          initial={{ opacity: 0, scale: 0.95, y: 40 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 40 }}
          transition={{ type: "spring", stiffness: 320, damping: 28 }}
          className="relative w-full max-w-md bg-[var(--surface)] border border-[var(--border-bright)] rounded-[2.5rem] shadow-2xl overflow-hidden z-10"
          style={{ ["--accent" as any]: accentColor }}
        >
          {/* Glow */}
          <div className="absolute top-0 right-0 w-40 h-40 bg-[var(--accent)]/10 blur-[60px] -translate-y-1/3 translate-x-1/3 pointer-events-none" />

          <div className="p-7 sm:p-8 relative">
            <button
              ref={closeRef}
              onClick={onClose}
              className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface2)] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              aria-label={t('share.close')}
            >
              <X size={20} />
            </button>

            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center mb-5 bg-black/40 border-2"
              style={{ borderColor: accentColor }}
            >
              <Share2 size={26} style={{ color: accentColor }} />
            </div>

            <div className="section-label mb-2">{t('share.sectionLabel')}</div>
            <h3 id={titleId} className="text-balance text-2xl font-extrabold tracking-tight mb-1.5">
              {celebrate ? t('share.titleCelebrate') : t('share.title')}
            </h3>
            <p className="text-pretty text-[var(--text-dim)] text-sm leading-relaxed mb-6">
              {celebrate
                ? t('share.subtitleCelebrate')
                : t('share.subtitle')}
            </p>

            {/* URL + copy */}
            <div className="flex items-center gap-2 mb-5">
              <div className="flex-1 flex items-center gap-2 min-w-0 bg-black/30 border border-[var(--border)] rounded-2xl px-4 py-3">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: accentColor, boxShadow: `0 0 10px ${accentColor}80` }}
                />
                <span className="font-mono text-sm text-white/80 truncate">{prettyUrl}</span>
              </div>
              <button
                onClick={copy}
                className="flex min-h-11 shrink-0 items-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold transition-transform active:scale-95 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                style={{ backgroundColor: accentColor, color: getContrastColor(accentColor) }}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? t('share.copied') : t('share.copy')}
              </button>
              <span className="sr-only" role="status" aria-live="polite">
                {copied ? tActions('copied') : copyState === "failed" ? tActions('copyFailed') : ""}
              </span>
            </div>

            {/* Native share (mobile) */}
            {canNative && (
              <button
                onClick={async () => {
                  if ((await shareNative()) === "failed") await copy();
                }}
                className="mb-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-bright)] text-sm font-bold text-white transition-colors hover:bg-white/5 active:bg-white/10"
              >
                <Share2 size={16} /> {t('share.shareNative')}
              </button>
            )}

            {/* Social targets */}
            <div className="grid grid-cols-5 gap-2 mb-5">
              {targets.map((t) => (
                <a
                  key={t.key}
                  href={t.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t.label}
                  className={`flex flex-col items-center justify-center min-w-0 min-h-14 gap-1.5 py-3 rounded-2xl bg-white/[0.03] border border-white/10 text-[var(--text-dim)] transition-colors active:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${t.className}`}
                >
                  {t.icon}
                  <span className="text-[10px] font-semibold tracking-tight">{t.label}</span>
                </a>
              ))}
            </div>

            {/* QR toggle */}
            <button
              onClick={() => setShowQr((v) => !v)}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-xs font-black uppercase tracking-widest text-[var(--text-muted)] hover:text-white border border-dashed border-[var(--border-bright)] transition-all"
            >
              <QrCode size={15} /> {showQr ? t('share.hideQr') : t('share.showQr')}
            </button>

            <AnimatePresence>
              {showQr && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-col items-center pt-5">
                    <div className="bg-white p-3 rounded-3xl shadow-lg">
                      {/* QR as progressive enhancement; modal works even if it fails to load */}
                      <img
                        src={qrSrc}
                        alt={t('share.qrAlt', { url: prettyUrl })}
                        width={200}
                        height={200}
                        className="w-[200px] h-[200px] rounded-xl"
                        loading="lazy"
                      />
                    </div>
                    <a
                      ref={qrDownloadRef}
                      href={qrSrc}
                      download={`huevsite-${username}-qr.png`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-[var(--text-muted)] hover:text-white transition-colors"
                    >
                      <Download size={13} /> {t('share.downloadQr')}
                    </a>
                    <p className="mt-2 text-[10px] text-[var(--text-dim)] text-center max-w-[240px] leading-relaxed">
                      {t('share.qrHint')}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}
