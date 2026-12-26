"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { PRESET_COLORS, getContrastColor } from "@/lib/profile-types";
import { Pipette, Sparkles } from "lucide-react";

interface Props {
  value: string;
  onChange: (color: string, confirmed: boolean) => void;
  subscriptionTier?: "free" | "pro";
}

export function ColorPicker({ value, onChange, subscriptionTier = "free" }: Props) {
  const t = useTranslations("dashboard");
  const displayed = value;

  const handlePreset = (color: string) => {
    // Click en preset: confirmar directamente
    onChange(color, true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 px-1">
        {PRESET_COLORS.map((color) => (
          <button
            key={color}
            onClick={() => handlePreset(color)}
            title={color}
            aria-label={color}
            aria-pressed={displayed.toLowerCase() === color.toLowerCase()}
            className="group relative h-11 w-11 shrink-0 rounded-xl border border-white/5 shadow-lg overflow-hidden transition-all hover:scale-110 active:scale-95 md:h-8 md:w-8 md:rounded-lg"
            style={{ backgroundColor: color }}
          >
            {displayed.toLowerCase() === color.toLowerCase() && (
              <motion.div
                layoutId="color-check"
                className="absolute inset-0 flex items-center justify-center bg-black/20 backdrop-blur-[1px]"
              >
                <Check
                  size={16}
                  style={{ color: getContrastColor(color) }}
                  strokeWidth={3}
                />
              </motion.div>
            )}
          </button>
        ))}

        {/* Custom Color Selector (PRO ONLY) */}
        <div className="relative h-11 w-11 shrink-0 md:h-8 md:w-8">
          <div
            className={`w-full h-full rounded-lg border border-white/5 flex items-center justify-center transition-all bg-[var(--surface2)] group/picker active:scale-95 ${subscriptionTier === 'pro' ? 'cursor-pointer hover:bg-[var(--surface)] hover:border-[var(--border-bright)]' : 'cursor-help opacity-60'
              }`}
            title={subscriptionTier === 'pro' ? t("colorPicker.customColor") : t("colorPicker.customColorPro")}
          >
            {subscriptionTier === 'pro' ? (
              <Pipette size={14} className="text-[var(--text-muted)] group-hover/picker:text-white transition-colors" />
            ) : (
              <Sparkles size={12} className="text-yellow-400" />
            )}
            {subscriptionTier === 'pro' && (
              <input
                type="color"
                value={value}
                aria-label={t("colorPicker.customColor")}
                onChange={(e) => onChange(e.target.value, true)}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            )}
            {subscriptionTier !== 'pro' && (
              <button
                type="button"
                aria-label={t("colorPicker.customColorPro")}
                className="absolute inset-0 rounded-lg"
                onClick={() => alert(t("colorPicker.upgradeAlert"))}
              />
            )}
          </div>
        </div>
      </div>

      <p className="text-pretty px-1 text-[13px] text-white/60">
        {t("colorPicker.hint")}
      </p>
    </div>
  );
}
