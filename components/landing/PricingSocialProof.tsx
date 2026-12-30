import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Quote, ArrowUpRight } from "lucide-react";
import { getFeaturedTestimonials } from "@/lib/testimonial-service";
import { discoveryHref } from "@/lib/discovery-nav";
import { safeInternalPath } from "@/lib/safe-url";

/** Server-rendered: reuse moderated testimonials, never imply a paid endorsement. */
export async function PricingSocialProof() {
  const testimonials = (await getFeaturedTestimonials())
    .filter(({ quote, username }) => quote.trim() && username?.trim())
    .slice(0, 3);
  if (!testimonials.length) return null;
  const t = await getTranslations("landing");

  return (
    <section aria-labelledby="pricing-proof-title" className="mt-16 border-t border-white/10 pt-12 sm:mt-20">
      <div className="mx-auto mb-8 max-w-xl text-center">
        <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)]">{t("proofEyebrow")}</p>
        <h2 id="pricing-proof-title" className="text-balance text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">{t("pricingProofTitle")}</h2>
        <p className="mt-3 text-sm leading-relaxed text-[var(--text-dim)]">{t("pricingProofDescription")}</p>
      </div>
      <div className={`grid gap-4 ${testimonials.length === 2 ? "md:grid-cols-2" : testimonials.length === 3 ? "md:grid-cols-3" : "mx-auto max-w-xl"}`}>
        {testimonials.map((testimonial) => (
          <figure key={testimonial.id} className="flex min-w-0 flex-col items-start gap-5 rounded-2xl border border-white/10 bg-[var(--surface)] p-6">
            <Quote aria-hidden="true" size={22} className="text-[var(--accent)]" />
            <blockquote className="w-full break-words text-sm leading-relaxed text-[var(--text-dim)]">{testimonial.quote}</blockquote>
            <figcaption className="mt-auto w-full border-t border-white/10 pt-4">
              <Link href={safeInternalPath(`/${encodeURIComponent(testimonial.username)}`, discoveryHref("explore"))} className="group flex min-h-[44px] items-center justify-between gap-3 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-white underline-offset-4 group-hover:underline">{testimonial.name || testimonial.username}</span>
                  <span className="block truncate font-mono text-xs text-[var(--text-dim)]">@{testimonial.username}</span>
                </span>
                <ArrowUpRight aria-hidden="true" size={16} className="shrink-0 text-[var(--text-dim)]" />
              </Link>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
