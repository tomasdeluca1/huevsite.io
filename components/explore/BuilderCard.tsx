"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { BuilderAvatar } from "@/components/discovery/BuilderAvatar";
import { CARD, FOCUS_RING } from "@/components/ui/classes";
import { countryName, flagEmoji } from "@/lib/countries";
import { HuevSkeleton } from "@/components/ui/HuevLoader";

export interface ExploreProfile {
  id: string;
  username: string;
  name: string;
  image?: string | null;
  tagline: string;
  accent_color: string;
  pro_since: string | null;
  builder_score?: number;
  is_winner?: boolean;
  country?: string | null;
  pro_fundador?: boolean | null;
}

/** Una fila del directorio. Toda la tarjeta es el link: no hay nada escondido en hover. */
export function BuilderCard({ profile }: { profile: ExploreProfile }) {
  const t = useTranslations("explore");
  const locale = useLocale();
  const name = profile.name || profile.username;

  return (
    <Link
      href={`/${profile.username}`}
      onClick={() => sessionStorage.setItem("huevsite_from_explore", "true")}
      className={`${CARD} group flex h-full min-w-0 flex-col gap-3 p-4 hover:border-white/25 active:bg-[var(--surface2)] ${
        profile.is_winner ? "!border-[var(--accent-mid)]" : ""
      } ${FOCUS_RING}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <BuilderAvatar name={name} image={profile.image} accentColor={profile.accent_color} size={48} className="rounded-xl" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-extrabold leading-snug tracking-tight text-white transition-colors group-hover:text-[var(--accent)]">{name}</h2>
          <p className="truncate text-[13px] text-white/60">@{profile.username}</p>
        </div>
        <p className="shrink-0 text-right leading-none">
          <span className="block text-lg font-extrabold tabular-nums tracking-tight text-white">{profile.builder_score || 0}</span>
          <span className="mt-1 block text-[11px] text-white/60">{t("statScore")}</span>
        </p>
      </div>

      <p className="line-clamp-2 min-h-[2.6em] text-pretty text-[13px] leading-[1.3] text-white/75">
        {profile.tagline || t("creatorFallback")}
      </p>

      <div className="mt-auto flex min-h-6 min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-white/65">
        {profile.is_winner && (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-bold text-[var(--accent)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/badge/laurel-dark.png" alt="" className="h-4 w-auto" />
            {t("winnerBadge")}
          </span>
        )}
        {profile.country && (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span aria-hidden>{flagEmoji(profile.country)}</span>
            <span className="truncate">{countryName(profile.country, locale)}</span>
          </span>
        )}
        {profile.pro_since && <span className="font-bold text-white/80">Pro</span>}
        {profile.pro_fundador && (
          <span className="whitespace-nowrap text-[11px] font-semibold tracking-wide text-white/55">{t("proFundadorBadge")}</span>
        )}
      </div>
    </Link>
  );
}

export function BuilderCardSkeleton() {
  return (
    <div aria-hidden className={`${CARD} flex h-[148px] flex-col gap-4 p-4`}>
      <div className="flex items-start gap-3">
        <HuevSkeleton className="h-12 w-12 shrink-0 rounded-xl" />
        <div className="flex-1 space-y-2 pt-1">
          <HuevSkeleton className="h-4 w-2/3 rounded" />
          <HuevSkeleton soft className="h-3 w-1/3 rounded" />
        </div>
        <HuevSkeleton className="h-5 w-10 rounded" />
      </div>
      <div className="space-y-2">
        <HuevSkeleton soft className="h-3 w-full rounded" />
        <HuevSkeleton soft className="h-3 w-3/5 rounded" />
      </div>
    </div>
  );
}
