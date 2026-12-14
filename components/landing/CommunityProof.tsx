import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, Quote } from "lucide-react";
import type { LandingTestimonial } from "@/lib/testimonial-service";
import { proxiedAvatar } from "@/lib/landing-avatar";
import { safeInternalPath } from "@/lib/safe-url";

interface CommunityProofProps {
  totalBuilders: number;
  projectCount: number;
  activeThisWeek: number;
  /** Already approved and featured, in the order selected by the admin. */
  testimonials: LandingTestimonial[];
}

/** A quiet, static summary of the data the landing already loads. */
export function CommunityProof({ totalBuilders, projectCount, activeThisWeek, testimonials }: CommunityProofProps) {
  const t = useTranslations("landing");
  const locale = useLocale();
  const metrics = [
    { label: "proofBuilders", value: totalBuilders },
    { label: "proofProjects", value: projectCount },
    { label: "proofActive", value: activeThisWeek },
  ].filter(({ value }) => Number.isSafeInteger(value) && value > 0);
  const testimonial = testimonials.find(({ quote, username }) => quote.trim() && username?.trim());

  // A failed query is not a zero-sized community, and never needs fake proof.
  if (!metrics.length && !testimonial) return null;

  return (
    <section aria-labelledby="community-proof-title" className="px-[var(--section-x)] pt-8 md:pt-12">
      <div className={`mx-auto grid max-w-[1100px] overflow-hidden rounded-[1.75rem] border border-white/10 bg-[var(--surface)] ${testimonial ? "lg:grid-cols-[1.1fr_1fr]" : ""}`}>
        <div className="flex flex-col items-start p-6 sm:p-8 lg:p-10">
          <p className="mb-4 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)]">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
            {t("proofEyebrow")}
          </p>
          <h2 id="community-proof-title" className="max-w-md text-balance text-[clamp(26px,3vw,36px)] font-bold leading-[1.1] tracking-[-0.035em] text-white">
            {t("proofTitle")}
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--text-dim)]">{t("proofDescription")}</p>

          {metrics.length > 0 && (
            <dl className="mt-7 flex w-full flex-wrap gap-x-8 gap-y-5 border-t border-white/10 pt-6">
              {metrics.map(({ label, value }) => (
                <div key={label} className="flex flex-col-reverse gap-1">
                  <dt className="text-xs text-[var(--text-dim)]">{t(label, { count: value })}</dt>
                  <dd className="text-2xl font-bold tabular-nums tracking-tight text-white sm:text-3xl">
                    {value.toLocaleString(locale === "en" ? "en-US" : "es-AR")}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <Link href="/explore" className="mt-6 inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-white underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]">
            {t("proofExplore")} <ArrowRight aria-hidden="true" size={16} />
          </Link>
        </div>

        {testimonial && (
          <figure className="flex min-w-0 flex-col items-start justify-between gap-6 border-t border-white/10 bg-white/[0.025] p-6 sm:p-8 lg:border-l lg:border-t-0 lg:p-10">
            <Quote aria-hidden="true" size={28} className="text-[var(--accent)]" />
            <blockquote className="w-full break-words text-lg font-medium leading-relaxed tracking-tight text-white sm:text-xl">{testimonial.quote}</blockquote>
            <figcaption className="mt-auto w-full">
              <Link href={safeInternalPath(`/${encodeURIComponent(testimonial.username)}`, "/explore")} className="group inline-flex min-h-[44px] max-w-full items-center gap-3 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]">
                {testimonial.avatarUrl && /^https?:\/\//i.test(testimonial.avatarUrl) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={proxiedAvatar(testimonial.avatarUrl, testimonial.username, 88)} alt="" width={44} height={44} loading="lazy" decoding="async" className="h-11 w-11 shrink-0 rounded-full object-cover" />
                ) : (
                  <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 font-bold text-[var(--accent)]">{(testimonial.name || testimonial.username).charAt(0).toUpperCase()}</span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold text-white underline-offset-4 group-hover:underline">{testimonial.name || testimonial.username}</span>
                  <span className="block truncate font-mono text-xs text-[var(--text-dim)]">@{testimonial.username}</span>
                </span>
              </Link>
              <Link href="#testimonios" className="mt-5 flex min-h-[44px] w-fit items-center gap-2 text-sm text-[var(--text-dim)] underline-offset-4 hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]">
                {t("proofTestimonials")} <ArrowRight aria-hidden="true" size={14} />
              </Link>
            </figcaption>
          </figure>
        )}
      </div>
    </section>
  );
}
