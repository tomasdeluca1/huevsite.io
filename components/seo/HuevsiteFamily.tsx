"use client";

import { useLocale, useTranslations } from "next-intl";
import { HUEVSITE_PRODUCTS, PERSON_URL, STUDIO_URL } from "@/lib/creator";
import type { Locale } from "@/lib/locale";

/**
 * "Más productos de Huevsite" band. Sits on the public marketing pages so the
 * creator and the product family are in the HTML, not only in JSON-LD.
 */
export function HuevsiteFamily() {
  const t = useTranslations("footer");
  const locale = useLocale();
  const lang: Locale = locale === "en" ? "en" : "es";

  return (
    <section aria-labelledby="huevsite-family-heading" className="border-t border-[var(--border)] px-6 py-10">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 id="huevsite-family-heading" className="text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent)]">
            {t("familyLabel")}
          </h2>
          <p className="text-sm text-[var(--text-dim)]">
            {t("familyBy")}{" "}
            <a
              href={PERSON_URL}
              rel="author noopener noreferrer"
              target="_blank"
              className="font-bold text-white/85 underline decoration-[var(--border)] underline-offset-2 hover:text-white"
            >
              Tomás Deluca
            </a>
            {" · "}
            <a
              href={STUDIO_URL}
              rel="noopener noreferrer"
              target="_blank"
              className="underline decoration-[var(--border)] underline-offset-2 hover:text-white"
            >
              Huevsite Studio
            </a>
          </p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HUEVSITE_PRODUCTS.map((product) => (
            <li key={product.url} className="min-w-0">
              <a
                href={product.url}
                rel="noopener noreferrer"
                target="_blank"
                className="font-bold text-white hover:text-[var(--accent)]"
              >
                {product.name}
              </a>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-dim)]">{product.blurb[lang]}</p>
              {product.appStore && (
                <a
                  href={product.appStore}
                  rel="noopener noreferrer"
                  target="_blank"
                  className="mt-1 inline-block text-[11px] font-mono text-[var(--text-muted)] underline decoration-[var(--border)] underline-offset-2 hover:text-white"
                >
                  App Store
                </a>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
