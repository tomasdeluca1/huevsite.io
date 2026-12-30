"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { LandingTestimonial } from "@/lib/testimonial-service";
import { TestimonialFaceBoard } from "@/components/landing/TestimonialFaceBoard";

function Face({ t, size }: { t: LandingTestimonial; size: number }) {
  return t.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={t.avatarUrl} alt="" width={size} height={size} loading="lazy" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-full bg-white/[0.08] font-black text-white/70" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {t.name.charAt(0).toUpperCase()}
    </span>
  );
}

function QuoteCard({ t, copy }: { t: LandingTestimonial; copy: boolean }) {
  return (
    <a
      href={`/${t.username}`}
      tabIndex={copy ? -1 : undefined}
      className="lift-card group flex h-full w-[300px] shrink-0 flex-col gap-4 rounded-[1.4rem] border border-white/10 bg-[var(--surface)] p-5 hover:border-[rgba(200,255,0,0.35)] md:w-[340px]"
    >
      <p className="line-clamp-4 text-sm leading-relaxed text-[var(--text-dim)]">{t.quote}</p>
      <span className="mt-auto flex items-center gap-2.5">
        <Face t={t} size={30} />
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-bold text-white underline-offset-4 group-hover:underline">{t.name}</span>
          <span className="block truncate font-mono text-[11px] text-[var(--text-muted)]">@{t.username}</span>
        </span>
      </span>
    </a>
  );
}

// "Lo que dicen los builders": la pizarra con las caras y, abajo, las citas en
// una sola fila. Todo sale de los testimonios aprobados; nada inventado.
export function TestimonialsWall({ testimonials }: { testimonials: LandingTestimonial[] }) {
  const t = useTranslations("landing");

  return (
    <section id="testimonios" tabIndex={-1} style={{ padding: "var(--section-y) 0 0" }} className="scroll-mt-20 overflow-hidden outline-none">
      <TestimonialFaceBoard testimonials={testimonials} />

      {testimonials.length >= 4 && (
        <div className="hv-marquee-wrap mt-10">
          <div className="hv-marquee-row flex overflow-hidden py-1">
            <div className="hv-marquee flex shrink-0 gap-3 pr-3" style={{ "--hv-dur": `${Math.max(40, testimonials.length * 9)}s` } as CSSProperties}>
              {[...testimonials, ...testimonials].map((x, i) => {
                const copy = i >= testimonials.length;
                return (
                  <div key={`${x.id}-${i}`} aria-hidden={copy || undefined}>
                    <QuoteCard t={x} copy={copy} />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="mt-6 text-center">
        <Link href="/testimonio" className="inline-flex min-h-[44px] items-center rounded-lg px-2 text-sm text-[var(--text-dim)] underline-offset-4 hover:text-white hover:underline">
          {t("testimonialsCta")}
        </Link>
      </div>
    </section>
  );
}
