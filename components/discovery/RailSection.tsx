import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { FOCUS_RING } from "@/components/ui/classes";

/** Un bloque de la barra lateral: título y, si hay más para ver, el link al lado. */
export function RailSection({ title, href, children }: { title: string; href?: string; children: ReactNode }) {
  const t = useTranslations("discovery");
  return (
    <section className="border-t border-[var(--border)] py-4 first:border-t-0 first:pt-0">
      <div className="mb-1 flex min-h-11 items-center justify-between gap-3 lg:min-h-8">
        <h2 className="min-w-0 truncate text-[13px] font-extrabold tracking-tight text-white">{title}</h2>
        {href && (
          <Link
            href={href}
            className={`inline-flex min-h-11 shrink-0 items-center rounded-lg text-xs font-semibold text-white/65 underline decoration-transparent underline-offset-4 transition-colors hover:text-white hover:decoration-current lg:min-h-8 ${FOCUS_RING}`}
          >
            {t("railSeeAll")}<span className="sr-only">: {title}</span>
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
