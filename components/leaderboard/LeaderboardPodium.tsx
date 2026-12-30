import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { Crown } from "lucide-react";
import { BuilderAvatar } from "@/components/discovery/BuilderAvatar";
import { BuilderBadges } from "@/components/leaderboard/BuilderBadges";
import { MY_RANK_ID, metricOf, type LbProfile, type RankedProps, type RankingSort } from "@/components/leaderboard/ranking";
import { FOCUS_RING } from "@/components/ui/classes";
import { HuevSkeleton } from "@/components/ui/HuevLoader";

// El orden del HTML es siempre 1, 2, 3. En celular el primero ocupa todo el
// ancho y los otros dos van abajo; desde sm el primero va al medio y más alto.
const PODIUM = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4";
const SLOTS = [
  "col-span-2 sm:order-2 sm:col-span-1",
  "sm:order-1 sm:mt-10",
  "sm:order-3 sm:mt-10",
];
const CARD_BOX = "flex h-full min-w-0 flex-col items-center rounded-2xl border px-3 pb-5 pt-6 text-center sm:px-5";
const MEDALS = ["bg-[var(--accent)]", "bg-[#D1D1D1]", "bg-[#D08B4C]"];

export function LeaderboardPodium({ profiles, sort, currentUserId }: {
  profiles: LbProfile[];
  sort: RankingSort;
  currentUserId?: string | null;
}) {
  return (
    <ol className={`lb-rise ${PODIUM}`}>
      {profiles.map((profile, i) => (
        <li key={profile.id} className={`min-w-0 ${SLOTS[i]}`}>
          <PodiumCard profile={profile} rank={i + 1} sort={sort} isMe={profile.id === currentUserId} />
        </li>
      ))}
    </ol>
  );
}

function PodiumCard({ profile, rank, sort, isMe }: RankedProps) {
  const t = useTranslations("leaderboard");
  const format = useFormatter();
  const first = rank === 1;
  const name = profile.name || profile.username;

  return (
    <Link
      id={isMe ? MY_RANK_ID : undefined}
      href={`/${profile.username}`}
      className={`${CARD_BOX} group ${
        first
          ? "border-[var(--accent-mid)] bg-[var(--surface)] bg-[linear-gradient(180deg,var(--accent-dim),transparent_65%)] hover:border-[var(--accent)]"
          : "border-[var(--border)] bg-[var(--surface)] hover:border-white/25"
      } ${isMe ? "!border-[var(--accent)]" : ""} active:bg-[var(--surface2)] ${FOCUS_RING}`}
    >
      <span className="relative">
        <BuilderAvatar
          name={name}
          image={profile.image}
          accentColor={profile.accent_color}
          size={first ? 88 : 64}
          className={`outline outline-1 -outline-offset-1 outline-white/10 ${first ? "rounded-3xl" : "rounded-2xl"}`}
        />
        <span
          className={`absolute -bottom-2.5 left-1/2 inline-flex h-6 min-w-6 -translate-x-1/2 items-center justify-center gap-1 rounded-full px-1.5 text-[13px] font-extrabold leading-none tabular-nums text-black ring-4 ring-[var(--surface)] ${MEDALS[rank - 1]}`}
        >
          {first && <Crown size={13} strokeWidth={2.6} aria-hidden />}
          {rank}
        </span>
      </span>

      <div className="mt-5 flex max-w-full min-w-0 items-center justify-center gap-1.5">
        <h3 className={`min-w-0 truncate font-extrabold tracking-tight text-white group-hover:text-[var(--accent)] ${first ? "text-xl" : "text-base"}`}>
          {name}
        </h3>
        <BuilderBadges profile={profile} isMe={isMe} />
      </div>
      <p className="max-w-full truncate text-[13px] text-white/65">@{profile.username}</p>
      <p className="mt-2 line-clamp-2 min-h-[2.6em] max-w-[30ch] text-pretty text-[13px] leading-[1.3] text-white/75 [overflow-wrap:anywhere]">
        {profile.tagline}
      </p>

      <p className="mt-auto flex max-w-full flex-wrap items-baseline justify-center gap-x-1.5 pt-3">
        <span className={`font-extrabold leading-none tracking-tight tabular-nums ${first ? "text-4xl text-[var(--accent)]" : "text-2xl text-white"}`}>
          {format.number(metricOf(profile, sort))}
        </span>
        <span className="text-xs font-semibold text-white/65">{t(`unit_${sort}`)}</span>
      </p>
    </Link>
  );
}

/** Mismas cajas que el podio real, para que nada salte al cargar. */
export function PodiumSkeleton() {
  return (
    <div className={PODIUM}>
      {SLOTS.map((slot, i) => (
        <div key={slot} className={`min-w-0 ${slot}`}>
          <div className={`${CARD_BOX} border-[var(--border)] bg-[var(--surface)]`}>
            <HuevSkeleton className={i === 0 ? "h-[88px] w-[88px] rounded-3xl" : "h-16 w-16 rounded-2xl"} />
            <div className={`mt-5 flex w-full items-center justify-center ${i === 0 ? "h-7" : "h-6"}`}>
              <HuevSkeleton className="h-4 w-28 max-w-[80%] rounded" />
            </div>
            <div className="flex h-5 w-full items-center justify-center"><HuevSkeleton soft className="h-3 w-20 rounded" /></div>
            <div className="mt-2 flex h-[34px] w-full flex-col items-center justify-center gap-1.5">
              <HuevSkeleton soft className="h-3 w-40 max-w-[90%] rounded" />
              <HuevSkeleton soft className="h-3 w-24 max-w-[60%] rounded" />
            </div>
            <div className="mt-auto pt-3"><HuevSkeleton className={i === 0 ? "h-9 w-24 rounded-lg" : "h-6 w-16 rounded-lg"} /></div>
          </div>
        </div>
      ))}
    </div>
  );
}
