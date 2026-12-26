"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Megaphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { parseSponsor, sponsorUrl, weeklySponsorHref, type Sponsor } from "@/lib/sponsor";

export function DashboardSponsor() {
  const t = useTranslations("dashboard.shell");
  const [sponsor, setSponsor] = useState<Sponsor | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/sponsor", { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (controller.signal.aborted) return;
        setSponsor(data?.sponsor ? parseSponsor(data.sponsor) : null);
        setLoaded(true);
      })
      .catch(() => { if (!controller.signal.aborted) setLoaded(true); });
    return () => controller.abort();
  }, []);

  return (
    <aside aria-label={t("sponsorLabel")} className="min-w-0 rounded-2xl border border-dashed border-white/15 p-5">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/35">{t("sponsorLabel")}</p>
      {!loaded ? <div aria-hidden className="mt-4 h-32 animate-pulse rounded-xl bg-white/[0.03]" /> : sponsor ? (
        <a href={weeklySponsorHref(sponsor, "dashboard_weekly_sponsor")} target="_blank" rel="sponsored noopener noreferrer" className="group mt-4 block rounded-xl outline-offset-4">
          <img src={sponsorUrl(sponsor.logo_url)} alt="" width={48} height={48} className="h-12 w-12 rounded-xl bg-white/5 object-contain" />
          <h2 className="mt-3 flex items-start justify-between gap-2 break-words text-base font-bold text-white">{sponsor.company_name}<ArrowUpRight size={16} className="mt-1 shrink-0 text-white/40 group-hover:text-white" /></h2>
          <p className="mt-2 break-words text-sm leading-relaxed text-white/50">{sponsor.tagline}</p>
        </a>
      ) : (
        <div className="mt-4">
          <Megaphone size={22} className="text-white/35" />
          <h2 className="mt-3 font-bold text-white/80">{t("sponsorEmptyTitle")}</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/45">{t("sponsorEmptyBody")}</p>
        </div>
      )}
      <Link href="/feed/sponsor" className="mt-4 inline-flex min-h-11 items-center gap-1 text-xs font-bold text-white/55 hover:text-white">{t("sponsorCta")}<ArrowUpRight size={13} /></Link>
    </aside>
  );
}
