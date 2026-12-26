"use client";

import { motion, AnimatePresence } from "framer-motion";
import { X, Sparkles, CheckCircle2, Check, Copy } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { openProCheckout } from "@/lib/checkout-browser";
import { XIcon } from "@/components/share/XIcon";
import { useShare } from "@/components/share/useShare";
import { profileShareUrl, xIntentUrl } from "@/lib/share-utils";
import { HuevSpinner } from "@/components/ui/HuevLoader";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  accentColor: string;
  username: string;
  onUnlocked: (extraBlocks: number) => void;
}

type Step = "prompt" | "tweeted" | "verifying" | "unlocked";

export function ShareModal({ isOpen, onClose, accentColor, username, onUnlocked }: Props) {
  const t = useTranslations("dashboard");
  const [step, setStep] = useState<Step>("prompt");
  const [isCapturing, setIsCapturing] = useState(false);
  const [tweetUrlInput, setTweetUrlInput] = useState("");

  // 5 rotating share templates so shares feel organic across the network
  // (each user posts a different message instead of the same canned one).
  const templates = t.raw("shareModal.tweetTemplates") as string[] | undefined;
  const [tplIdx] = useState(() =>
    Array.isArray(templates) && templates.length > 0
      ? Math.floor(Math.random() * templates.length)
      : 0
  );
  const shareText = (Array.isArray(templates) && templates[tplIdx]) || "huevsite.io";
  const tweetUrl = xIntentUrl({ text: shareText, url: profileShareUrl(username) });

  const handleTweet = async () => {
    setIsCapturing(true);
    try {
      // Abrimos el intent de X con el texto pre-llenado
      window.open(tweetUrl, "_blank", "width=600,height=450");
      setStep("tweeted");
    } finally {
      setIsCapturing(false);
    }
  };

  const handleConfirmTweet = async () => {
    if (!tweetUrlInput.includes("twitter.com/") && !tweetUrlInput.includes("x.com/")) {
      alert(t("shareModal.invalidLinkAlert"));
      return;
    }

    setStep("verifying");
    try {
      const res = await fetch("/api/social/share-unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tweetUrl: tweetUrlInput })
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setStep("unlocked");
        onUnlocked(typeof data.extraBlocks === "number" ? data.extraBlocks : 3);
      } else {
        const data = await res.json();
        alert(data.error || t("shareModal.verifyErrorAlert"));
        setStep("tweeted");
      }
    } catch {
      alert(t("shareModal.connectionErrorAlert"));
      setStep("tweeted");
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <AnimatePresence>
      <div className="portal-root fixed inset-0 z-[300] flex items-center justify-center p-4 lg:p-0">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/80 backdrop-blur-md"
          onClick={onClose}
        />
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 50 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 50 }}
          className="relative w-[90%] max-w-md bg-[var(--surface)] border border-[var(--border-bright)] rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col z-10 mx-auto"
        >
          <div className="p-8 text-center relative">
            <button
              onClick={onClose}
              aria-label={t("shareModal.close")}
              className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface2)] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <X size={20} />
            </button>

            {step === "unlocked" ? (
              <UnlockedView accentColor={accentColor} onClose={onClose} />
            ) : (
              <PromptView
                step={step}
                accentColor={accentColor}
                username={username}
                isCapturing={isCapturing}
                tweetUrlInput={tweetUrlInput}
                setTweetUrlInput={setTweetUrlInput}
                onTweet={handleTweet}
                onConfirm={handleConfirmTweet}
                onUpgrade={openProCheckout}
              />
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}

function PromptView({
  step,
  accentColor,
  username,
  isCapturing,
  tweetUrlInput,
  setTweetUrlInput,
  onTweet,
  onConfirm,
  onUpgrade,
}: {
  step: Step;
  accentColor: string;
  username: string;
  isCapturing: boolean;
  tweetUrlInput: string;
  setTweetUrlInput: (v: string) => void;
  onTweet: () => void;
  onConfirm: () => void;
  onUpgrade: () => void;
}) {
  const t = useTranslations("dashboard");
  const tShare = useTranslations("shared.shareActions");
  const { copyState, copy } = useShare({ url: profileShareUrl(username), text: "" });
  const copyLabel = copyState === "copied" ? tShare("copied") : copyState === "failed" ? tShare("copyFailed") : tShare("copyLink");
  return (
    <>
      <div
        className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-6 bg-black/40 border-2 text-white"
        style={{ borderColor: accentColor }}
      >
        <Sparkles size={28} style={{ color: accentColor }} />
      </div>

      <div className="section-label mb-2 mx-auto justify-center">{t("shareModal.sectionLabel")}</div>
      <h3 className="text-balance text-2xl font-extrabold tracking-tight mb-3">
        {t("shareModal.promptTitle")}
      </h3>

      {step === "prompt" && (
        <>
          <p className="text-[var(--text-dim)] text-sm max-w-[280px] mx-auto leading-relaxed mb-8">
            {t("shareModal.promptIntroPrefix")} <strong className="text-white">{t("shareModal.promptIntroHighlight")}</strong>{t("shareModal.promptIntroSuffix")}<br />
            {t("shareModal.promptIntroLine2")}
          </p>

          {/* Link del perfil, listo para copiar */}
          <button
            type="button"
            onClick={copy}
            className="mb-8 flex min-h-14 w-full items-center gap-3 rounded-2xl border bg-black/30 p-4 text-left font-mono text-xs transition-colors hover:bg-black/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            style={{ borderColor: `${accentColor}30` }}
          >
            <span className="min-w-0 flex-1 truncate" style={{ color: accentColor }}>huevsite.io/{username}</span>
            <span className="flex shrink-0 items-center gap-1.5 font-sans font-bold text-white/80">
              {copyState === "copied" ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
              <span role="status" aria-live="polite">{copyLabel}</span>
            </span>
          </button>

          <div className="space-y-3">
            <button
              onClick={onTweet}
              disabled={isCapturing}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-bold text-sm transition-all text-black"
              style={{ backgroundColor: accentColor, opacity: isCapturing ? 0.7 : 1 }}
            >
              {isCapturing ? (
                <><HuevSpinner size={16} /> {t("shareModal.preparingTweet")}</>
              ) : (
                <><XIcon size={15} /> {t("shareModal.tweetAndRequest")}</>
              )}
            </button>
            <button
              onClick={onUpgrade}
              className="w-full py-3 rounded-2xl border border-[var(--border-bright)] text-sm font-medium text-[var(--text-dim)] hover:text-white hover:border-white transition-all flex items-center justify-center gap-2"
            >
              {t("shareModal.goToPro")}
            </button>
          </div>
        </>
      )}

      {(step === "tweeted" || step === "verifying") && (
        <>
          <p className="text-[var(--text-dim)] text-sm max-w-[280px] mx-auto leading-relaxed mb-6">
            {t("shareModal.alreadyTweeted")}
          </p>

          <input
            type="url"
            inputMode="url"
            aria-label={t("shareModal.postLinkLabel")}
            placeholder="https://x.com/usuario/status/123..."
            value={tweetUrlInput}
            onChange={e => setTweetUrlInput(e.target.value)}
            className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-2xl p-4 mb-6 text-base sm:text-sm outline-none focus:border-[var(--accent)] transition-colors placeholder:text-[var(--text-muted)]"
          />

          <button
            onClick={onConfirm}
            disabled={step === "verifying" || !tweetUrlInput}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-bold text-sm transition-all text-black disabled:opacity-50"
            style={{ backgroundColor: accentColor }}
          >
            {step === "verifying" ? (
              <><HuevSpinner size={16} /> {t("shareModal.verifying")}</>
            ) : (
              <>{t("shareModal.verifyAndUnlock")}</>
            )}
          </button>
          <button
            onClick={onTweet}
            className="w-full mt-3 py-3 rounded-2xl border border-[var(--border-bright)] text-sm text-[var(--text-muted)] hover:text-white transition-all"
          >
            <XIcon size={13} className="mr-1.5 inline" />
            {t("shareModal.tweetAgain")}
          </button>
        </>
      )}
    </>
  );
}

function UnlockedView({ accentColor, onClose }: { accentColor: string; onClose: () => void }) {
  const t = useTranslations("dashboard");
  return (
    <>
      <CheckCircle2 size={48} className="mx-auto mb-6" style={{ color: accentColor }} />
      <div className="section-label mb-2 mx-auto justify-center">{t("shareModal.unlockedSectionLabel")}</div>
      <h3 className="text-balance text-2xl font-extrabold tracking-tight mb-3">
        {t("shareModal.unlockedTitle")}
      </h3>
      <p className="text-[var(--text-dim)] text-sm max-w-[260px] mx-auto leading-relaxed mb-8">
        {t("shareModal.unlockedBody")}
      </p>
      <button
        onClick={onClose}
        className="w-full py-4 rounded-2xl font-bold text-sm text-black transition-all"
        style={{ backgroundColor: accentColor }}
      >
        {t("shareModal.keepBuilding")}
      </button>
    </>
  );
}
