import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { BuilderAvatar } from "@/components/discovery/BuilderAvatar";
import { BuilderBadges } from "@/components/leaderboard/BuilderBadges";
import { MY_RANK_ID, metricOf, type LbProfile, type RankedProps, type RankingSort } from "@/components/leaderboard/ranking";
import { HuevSkeleton } from "@/components/ui/HuevLoader";

// Una sola caja: radio 16 afuera, 4 de aire y 12 en cada fila.
const LIST = "rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1";
const ROW = "flex min-w-0 items-center gap-3 rounded-xl px-2 py-2.5 sm:gap-4 sm:px-4";
const RANK = "w-7 shrink-0 text-right text-sm font-extrabold tabular-nums";
// En desktop el tagline tiene su columna, para que los nombres se lean de corrido.
const IDENTITY = "min-w-0 flex-1 md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-center md:gap-6";

/** Del cuarto puesto en adelante. */
export function LeaderboardRows({ profiles, firstRank, sort, currentUserId }: {
  profiles: LbProfile[];
  firstRank: number;
  sort: RankingSort;
  currentUserId?: string | null;
}) {
  return (
    <ol start={firstRank} className={`lb-rise ${LIST}`}>
      {profiles.map((profile, i) => (
        <li key={profile.id}>
          <LeaderboardRow profile={profile} rank={firstRank + i} sort={sort} isMe={profile.id === currentUserId} />
        </li>
      ))}
    </ol>
  );
}

function LeaderboardRow({ profile, rank, sort, isMe }: RankedProps) {
  const t = useTranslations("leaderboard");
  const format = useFormatter();
  const name = profile.name || profile.username;

  return (
    <Link
      id={isMe ? MY_RANK_ID : undefined}
      href={`/${profile.username}`}
      className={`${ROW} group focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)] ${
        isMe
          ? "bg-[var(--accent-dim)] ring-1 ring-inset ring-[var(--accent-mid)] hover:ring-[var(--accent)]"
          : "hover:bg-white/[0.05] active:bg-white/[0.09]"
      }`}
    >
      <span className={`${RANK} ${isMe ? "text-[var(--accent)]" : "text-white/65"}`}>{rank}</span>
      <BuilderAvatar name={name} image={profile.image} accentColor={profile.accent_color} size={44} className="rounded-xl outline outline-1 -outline-offset-1 outline-white/10" />

      <div className={IDENTITY}>
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3 className="min-w-0 truncate text-[15px] font-extrabold leading-snug tracking-tight text-white group-hover:text-[var(--accent)]">{name}</h3>
            <BuilderBadges profile={profile} isMe={isMe} />
          </div>
          <p className="truncate text-[13px] leading-snug text-white/65">@{profile.username}</p>
        </div>
        {profile.tagline && <p className="truncate text-[13px] leading-snug text-white/75">{profile.tagline}</p>}
      </div>

      <p className="shrink-0 text-right">
        <span className="text-lg font-extrabold tracking-tight tabular-nums text-white">{format.number(metricOf(profile, sort))}</span>{" "}
        {/* En celular la métrica ya la dice la pestaña elegida. */}
        <span className="text-xs text-white/65 max-sm:sr-only">{t(`unit_${sort}`)}</span>
      </p>
    </Link>
  );
}

export function RowsSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className={LIST}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`${ROW} h-[76px] md:h-16`}>
          <div className={`${RANK} flex justify-end`}><HuevSkeleton soft className="h-3.5 w-4 rounded" /></div>
          <HuevSkeleton className="h-11 w-11 shrink-0 rounded-xl" />
          <div className={IDENTITY}>
            <div className="space-y-2">
              <HuevSkeleton className="h-3.5 w-36 max-w-[70%] rounded" />
              <HuevSkeleton soft className="h-3 w-24 max-w-[50%] rounded" />
            </div>
            <HuevSkeleton soft className="h-3 w-3/4 rounded max-md:mt-2" />
          </div>
          <HuevSkeleton className="h-5 w-12 shrink-0 rounded" />
        </div>
      ))}
    </div>
  );
}
