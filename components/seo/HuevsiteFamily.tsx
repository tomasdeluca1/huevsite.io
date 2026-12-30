"use client";

import { useLocale, useTranslations } from "next-intl";
import { CrossPromoLink } from "@/components/promo/CrossPromoLink";
import { BUILDER_SIBLINGS, crossPromoHref, referralHref } from "@/lib/cross-promo";
import { STUDIO_URL } from "@/lib/creator";
import type { Locale } from "@/lib/locale";

/**
 * "Más de Huevsite" on the marketing pages. Builders cluster only
 * (Creatibro), plus the hub directory. The creator credit
 * links to huevsite.com with UTM. JSON-LD keeps the clean Person @id.
 */
export function HuevsiteFamily() {
  const t = useTranslations("footer");
  const locale = useLocale();
  const lang: Locale = locale === "en" ? "en" : "es";

  return (
    <section aria-labelledby="huevsite-family-heading" className="border-t border-[var(--border)] px-6 py-10">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="huevsite-family-heading" className="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent)]">
              {t("familyLabel")}
            </h2>
            <p className="text-sm text-[var(--text-dim)]">
              {t("familyBy")}{" "}
              <CrossPromoLink
                href={crossPromoHref("huevsite")}
                target="huevsite"
                placement="attribution"
                rel="author noopener noreferrer"
                className="font-bold text-white/85 underline decoration-[var(--border)] underline-offset-2 hover:text-white"
              >
                {t("familyByName")}
              </CrossPromoLink>
              {t("familyByRest")}
              {" · "}
              <a
                href={referralHref(STUDIO_URL)}
                rel="noopener noreferrer"
                target="_blank"
                className="underline decoration-[var(--border)] underline-offset-2 hover:text-white"
              >
                Huevsite Studio
              </a>
            </p>
          </div>
          <CrossPromoLink
            href={crossPromoHref("productos")}
            target="productos"
            placement="footer"
            className="-my-3.5 inline-block py-3.5 text-xs font-mono text-[var(--text-muted)] underline decoration-[var(--border)] underline-offset-2 hover:text-white"
          >
            {t("familySeeAll")}
          </CrossPromoLink>
        </div>
        <ul className={`grid gap-4 ${BUILDER_SIBLINGS.length > 1 ? "sm:grid-cols-2" : ""}`}>
          {BUILDER_SIBLINGS.map((product) => (
            <li key={product.target} className="min-w-0">
              <CrossPromoLink
                href={crossPromoHref(product.target)}
                target={product.target}
                placement="footer"
                className="-my-2.5 inline-block py-2.5 font-bold text-white hover:text-[var(--accent)]"
              >
                {product.name}
              </CrossPromoLink>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-dim)]">{product.blurb[lang]}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
