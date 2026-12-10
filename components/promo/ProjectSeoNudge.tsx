"use client";

import { useTranslations } from "next-intl";
import { crossPromoHref } from "@/lib/cross-promo";
import { CrossPromoLink } from "@/components/promo/CrossPromoLink";

/** Inline card in the project editor, next to the URL the builder just set. */
export function ProjectSeoNudge() {
  const t = useTranslations("dashboard");

  return (
    <div className="rounded-xl border border-[var(--border)] bg-black/30 px-3.5 py-3">
      <p className="text-xs leading-relaxed text-[var(--text-dim)]">
        {t("blockEditor.project.seoNudge")}
      </p>
      <CrossPromoLink
        href={crossPromoHref("seoggestion", "project_url")}
        target="seoggestion"
        placement="project_url"
        className="mt-1.5 inline-flex text-[11px] font-mono font-bold uppercase tracking-wide text-[var(--accent)] hover:underline"
      >
        {t("blockEditor.project.seoNudgeCta")}
      </CrossPromoLink>
    </div>
  );
}
