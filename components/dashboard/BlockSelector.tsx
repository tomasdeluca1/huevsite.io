"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Plus, X, Layout as LayoutIcon, MessageSquare, Rocket, Github, Star, Layers, Users, BookOpen, Sparkles, FileText, Image, Award, Trophy, PenTool, Globe, Lock } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslations } from "next-intl";
import { BlockType, MAX_FREE_BLOCKS, MAX_PRO_BLOCKS, isDarkColor, getContrastColor } from "@/lib/profile-types";
import { UpgradeModal } from "@/components/dashboard/UpgradeModal";
import { ShareModal } from "@/components/dashboard/ShareModal";

interface BlockSelectorProps {
  onAdd: (type: BlockType) => void;
  accentColor: string;
  currentBlockCount: number;
  subscriptionTier?: "free" | "pro";
  username?: string;
  twitterShareUnlocked?: boolean;
  extraBlocksFromShare?: number;
  onShareUnlocked?: (extraBlocks: number) => void;
  /** Solo el botón, para la barra de herramientas del dashboard. */
  compact?: boolean;
}

export function BlockSelector({
  compact = false,
  onAdd,
  accentColor,
  currentBlockCount,
  subscriptionTier = "free",
  username = "",
  twitterShareUnlocked = false,
  extraBlocksFromShare = 0,
  onShareUnlocked,
}: BlockSelectorProps) {
  const t = useTranslations("dashboard");
  const [isOpen, setIsOpen] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const effectiveLimit = subscriptionTier === "pro"
    ? MAX_PRO_BLOCKS
    : MAX_FREE_BLOCKS + extraBlocksFromShare;

  const atLimit = currentBlockCount >= effectiveLimit;
  // Pro users can claim the share-unlock too — so the +3 is banked in
  // extra_blocks_from_share and they keep 8 (not 5) if they ever downgrade.
  const canUnlockExtraBlocks = !twitterShareUnlocked;

  const categories = [
    {
      name: t("blockSelector.cat_socialStats"),
      blocks: [
        { type: "github", icon: <Github size={18} />, label: t("blockSelector.github_label"), desc: t("blockSelector.github_desc") },
        { type: "social", icon: <MessageSquare size={18} />, label: t("blockSelector.social_label"), desc: t("blockSelector.social_desc") },
        { type: "community", icon: <Users size={18} />, label: t("blockSelector.community_label"), desc: t("blockSelector.community_desc") },
      ],
    },
    {
      name: t("blockSelector.cat_projects"),
      blocks: [
        { type: "project", icon: <LayoutIcon size={18} />, label: t("blockSelector.project_label"), desc: t("blockSelector.project_desc") },
        { type: "building", icon: <Rocket size={18} />, label: t("blockSelector.building_label"), desc: t("blockSelector.building_desc") },
        { type: "achievement", icon: <Trophy size={18} />, label: t("blockSelector.achievement_label"), desc: t("blockSelector.achievement_desc") },
        { type: "certification", icon: <Award size={18} />, label: t("blockSelector.certification_label"), desc: t("blockSelector.certification_desc") },
        { type: "ecosystem", icon: <Globe size={18} />, label: t("blockSelector.ecosystem_label"), desc: t("blockSelector.ecosystem_desc"), proOnly: true },
        { type: "stack", icon: <Layers size={18} />, label: t("blockSelector.stack_label"), desc: t("blockSelector.stack_desc") },
      ],
    },
    {
      name: t("blockSelector.cat_content"),
      blocks: [
        { type: "media", icon: <Image size={18} />, label: t("blockSelector.media_label"), desc: t("blockSelector.media_desc") },
        { type: "writing", icon: <BookOpen size={18} />, label: t("blockSelector.writing_label"), desc: t("blockSelector.writing_desc") },
        { type: "metric", icon: <Star size={18} />, label: t("blockSelector.metric_label"), desc: t("blockSelector.metric_desc") },
        { type: "hero", icon: <Sparkles size={18} />, label: t("blockSelector.hero_label"), desc: t("blockSelector.hero_desc") },
        { type: "cv", icon: <FileText size={18} />, label: t("blockSelector.cv_label"), desc: t("blockSelector.cv_desc") },
        { type: "custom", icon: <PenTool size={18} />, label: t("blockSelector.custom_label"), desc: t("blockSelector.custom_desc") },
      ],
    },
  ];

  const handleBlockClick = (type: BlockType, proOnly?: boolean) => {
    if (proOnly && subscriptionTier !== "pro") {
      setIsUpgradeModalOpen(true);
      setIsOpen(false);
      return;
    }
    if (atLimit) {
      if (twitterShareUnlocked) {
        setIsUpgradeModalOpen(true);
      } else {
        setIsShareModalOpen(true);
      }
      setIsOpen(false);
      return;
    }
    onAdd(type);
    setIsOpen(false);
  };

  const trigger = compact ? (
    <button
      type="button"
      onClick={() => setIsOpen(!isOpen)}
      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-extrabold md:min-h-10 md:w-auto"
      style={{ backgroundColor: accentColor, color: getContrastColor(accentColor) }}
    >
      <Plus size={16} strokeWidth={2.6} />
      {t("shell.addBlock")}
      {subscriptionTier !== "pro" && (
        <span className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums">
          {currentBlockCount}/{effectiveLimit}
        </span>
      )}
    </button>
  ) : null;

  return (
    <div className={`relative ${compact ? "w-full md:w-auto" : ""}`}>
      {trigger}
      {!compact && (<>
      <div className="flex items-center justify-between mb-2">
        <div className="text-[9px] font-mono text-[var(--text-muted)] uppercase tracking-[0.1em]">
          {t("blockSelector.blockCount", { current: currentBlockCount, max: effectiveLimit })}
        </div>
        {subscriptionTier !== "pro" && (
          <div className="text-[9px] font-mono text-[var(--text-muted)]">
            {atLimit ? (
              <span className="text-yellow-400">{t("blockSelector.limitReached")}</span>
            ) : (
              <span>{t("blockSelector.remaining", { n: effectiveLimit - currentBlockCount })}</span>
            )}
          </div>
        )}
      </div>

      {canUnlockExtraBlocks && (
        <button
          onClick={() => setIsShareModalOpen(true)}
          className="mb-3 w-full rounded-[1.4rem] border border-[var(--border-bright)] bg-[linear-gradient(135deg,rgba(255,255,255,0.06),rgba(255,255,255,0.02))] p-4 text-left transition-all hover:border-[var(--accent)]/40 hover:bg-[var(--surface2)]"
        >
          <div className="flex items-start gap-3">
            <div
              className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border"
              style={{ borderColor: `${accentColor}40`, backgroundColor: `${accentColor}12` }}
            >
              <Sparkles size={16} style={{ color: accentColor }} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--accent)]">
                {subscriptionTier === "pro" ? t("blockSelector.bonusEyebrowPro") : t("blockSelector.bonusEyebrowFree")}
              </div>
              <p className="mt-1 text-sm font-bold text-white">
                {subscriptionTier === "pro" ? t("blockSelector.bonusTitlePro") : t("blockSelector.bonusTitleFree")}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-dim)]">
                {subscriptionTier === "pro"
                  ? t("blockSelector.bonusDescPro")
                  : t("blockSelector.bonusDescFree")}
              </p>
            </div>
          </div>
        </button>
      )}

      <button
        onClick={() => setIsOpen(!isOpen)}
        className="btn btn-accent w-full !rounded-2xl flex items-center justify-center gap-2 py-4 border"
        style={{
          backgroundColor: accentColor,
          borderColor: isDarkColor(accentColor) ? 'rgba(255,255,255,0.15)' : 'transparent'
        }}
      >
        {isOpen ? <X size={20} /> : <Plus size={20} />}
        {isOpen ? t("blockSelector.close") : t("blockSelector.addBlock")}
      </button>
      </>)}

      {mounted && createPortal(
        <AnimatePresence>
          {isOpen && (
            <div className="portal-root fixed inset-0 z-[300] flex items-end md:items-center justify-center p-0 md:p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-black/80 backdrop-blur-md"
                onClick={() => setIsOpen(false)}
              />
              <motion.div
                initial={{ opacity: 0, y: "100%" }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: "100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 300 }}
                className="relative w-full md:w-[90%] md:max-w-xl bg-[var(--surface)] border-t md:border border-[var(--border-bright)] rounded-t-[2.5rem] md:rounded-[2.5rem] shadow-2xl overflow-hidden z-10 mx-auto max-h-[90vh] flex flex-col pt-4 md:pt-0"
              >
                <div className="w-12 h-1.5 bg-[var(--border-bright)] rounded-full mx-auto md:hidden mb-4 shrink-0" />
                <div className="p-6 md:p-8 shrink-0 bg-transparent md:bg-black/40 border-b border-[var(--border)]">
                  <div className="section-label mb-2 hidden md:block">// {t("blockSelector.library")}</div>
                  <h3 className="text-2xl md:text-3xl font-extrabold tracking-tight">{t("blockSelector.libraryTitle")}</h3>
                </div>

                <div className="p-4 md:p-6 overflow-y-auto custom-scrollbar flex-1">
                  <div className="space-y-8 md:space-y-10">
                    {categories.map((cat, i) => (
                      <div key={i}>
                        <h4 className="text-[11px] uppercase font-mono tracking-[0.2em] text-[var(--accent)] mb-5 px-2 font-black italic shadow-[var(--accent)]/10 text-glow">{cat.name}</h4>
                        <div className="grid grid-cols-2 gap-3">
                          {cat.blocks.map((block) => {
                            const isLocked = block.proOnly && subscriptionTier !== "pro";
                            return (
                            <button
                              key={block.type}
                              onClick={() => handleBlockClick(block.type as BlockType, block.proOnly)}
                              className={`flex items-start gap-4 p-4 rounded-3xl hover:bg-[var(--surface2)] border border-transparent hover:border-[var(--border-bright)] transition-all group text-left relative ${isLocked ? "opacity-60" : ""}`}
                            >
                              {isLocked && (
                                <div className="absolute top-3 right-3 flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30">
                                  <Lock size={10} className="text-amber-500" />
                                  <span className="text-[9px] font-black text-amber-500 uppercase tracking-wider">{t("blockSelector.proBadge")}</span>
                                </div>
                              )}
                              <div
                                className="p-3.5 rounded-2xl bg-[var(--surface2)] text-[var(--text-dim)] group-hover:text-black group-hover:bg-[var(--accent)] transition-all flex-shrink-0 shadow-lg"
                                style={{ "--accent": accentColor } as React.CSSProperties}
                              >
                                {block.icon}
                              </div>
                              <div className="flex-1">
                                <h5 className="text-[15px] font-extrabold mb-1 tracking-tight text-white group-hover:text-[var(--accent)] transition-colors">{block.label}</h5>
                                <p className="text-[12px] text-[var(--text-dim)] leading-relaxed font-medium">{block.desc}</p>
                              </div>
                            </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 bg-black/20 text-center border-t border-[var(--border)]">
                  <p className="text-[10px] text-[var(--text-muted)] font-mono uppercase tracking-[0.1em]">
                    {t("blockSelector.comingSoon")}
                  </p>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      <UpgradeModal
        isOpen={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
        accentColor={accentColor}
      />

      <ShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        accentColor={accentColor}
        username={username}
        onUnlocked={(extraBlocks) => {
          onShareUnlocked?.(extraBlocks);
        }}
      />
    </div>
  );
}
