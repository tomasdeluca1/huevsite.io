"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import { Compass, Medal, Rocket, Trophy, type LucideIcon } from "lucide-react";
import type { NetworkPulse, WinnerHistoryItem } from "@/lib/showcase-service";
import type { WallBuilder } from "@/lib/community-wall";
import { COMMUNITY_IMAGE_EXCLUDED } from "@/lib/community-exclusions";
import { proxiedAvatar } from "@/lib/landing-avatar";
import { Reveal } from "@/components/landing/Reveal";

const label = "flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)]";
const textLink = "inline-flex min-h-[44px] items-center text-sm font-semibold text-white underline-offset-4 hover:underline";

function avatarSrc(src: string | null, username: string, size: number, showExcluded = false): string | null {
  if (!src || !/^https?:\/\//i.test(src)) return null;
  if (!showExcluded && COMMUNITY_IMAGE_EXCLUDED.has(username.toLowerCase())) return null;
  return proxiedAvatar(src, username, size * 2);
}

function Avatar({ src, username, name, size, className = "", showExcluded = false }: { src: string | null; username: string; name: string; size: number; className?: string; showExcluded?: boolean }) {
  const url = avatarSrc(src, username, size, showExcluded);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" width={size} height={size} loading="lazy" className={`shrink-0 rounded-full object-cover ${className}`} style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-[#1c1c1e] font-black text-white/70 ${className}`} style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {(name || username).charAt(0).toUpperCase()}
    </span>
  );
}

interface Props {
  /** Caras del muro, para la entrada a Explorar. */
  builders: WallBuilder[];
  winners: WinnerHistoryItem[];
  networkPulse?: NetworkPulse;
  loggedIn: boolean;
  onTrack: (event: string, payload?: Record<string, unknown>) => void;
}

// Qué te da la comunidad, en un solo panel: quién es el Builder de la Semana y
// las tres puertas de entrada (Builders Hunt, Explorar y Ranking). Las cifras
// de la comunidad viven en CommunityProof; acá solo hay personas reales.
export function CommunityValue({ builders, winners, networkPulse, loggedIn, onTrack }: Props) {
  const t = useTranslations("landing");
  const locale = useLocale();
  const fmt = (n: number) => n.toLocaleString(locale === "en" ? "en-US" : "es-AR");
  const rich = { accent: (c: ReactNode) => <span className="accent">{c}</span> };
  const top3 = networkPulse?.top3 ?? [];
  // Los primeros del muro son los ganadores, que ya aparecen arriba.
  const faces = builders.filter((b) => !b.winner).slice(0, 6);

  return (
    <section aria-labelledby="community-value-title" style={{ padding: "var(--section-y) var(--section-x) 0" }}>
      <div className="mx-auto flex max-w-[1100px] flex-col gap-10">
        <Reveal className="mx-auto max-w-[720px] text-center">
          <div className="section-label">{t("cvLabel")}</div>
          <h2 id="community-value-title" className="section-title">{t.rich("manifestoTitle", rich)}</h2>
          <p className="section-sub mx-auto max-w-[620px]">{t("manifestoBody")}</p>
        </Reveal>

        <Reveal className="overflow-hidden rounded-[1.75rem] border border-white/10 bg-[var(--surface)]">
          {winners.length > 0 && <WinnerRow winners={winners} fmt={fmt} onTrack={onTrack} />}

          <div className="grid divide-y divide-white/10 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
            <Door icon={Rocket} name={t("cvHuntLabel")} title={t("cvHuntTitle")} body={t("cvHuntSub")}>
              <div className="flex flex-wrap gap-x-6">
                <Link href="/feed" onClick={() => onTrack("landing_cv_hunt_feed")} className={textLink}>{t("cvHuntFeed")}</Link>
                <Link href={loggedIn ? "/dashboard" : "/login"} onClick={() => onTrack("landing_cv_hunt_launch")} className={textLink}>{t("cvHuntLaunch")}</Link>
              </div>
            </Door>

            <Door icon={Compass} name={t("linkExplore")} title={t("cvExploreTitle")} body={t("cvExploreSub")}>
              {faces.length > 0 && (
                <div className="mb-3 flex" aria-hidden>
                  {faces.map((b, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={b.username} src={b.image} alt="" width={40} height={40} loading="lazy" className={`h-10 w-10 rounded-full border-2 border-[var(--surface)] bg-[#1c1c1e] object-cover ${i > 0 ? "-ml-2" : ""}`} />
                  ))}
                </div>
              )}
              <Link href="/explore" onClick={() => onTrack("landing_cv_explore")} className={textLink}>{t("cvExploreCta")}</Link>
            </Door>

            <Door icon={Medal} name={t("cvRankLabel")} title={t.rich("cvScoreTitle", rich)}>
              {top3.length >= 3 && (
                <ol className="mb-1">
                  {top3.map((b, i) => (
                    <li key={b.username}>
                      <Link href={`/${b.username}`} onClick={() => onTrack("landing_cv_rank_click", { username: b.username })} className="group flex min-h-[44px] items-center gap-3 rounded-lg">
                        <span className={`w-4 text-sm font-black tabular-nums ${i === 0 ? "text-[var(--accent)]" : "text-[var(--text-muted)]"}`}>{i + 1}</span>
                        <Avatar src={b.image} username={b.username} name={b.name || b.username} size={28} />
                        <span className="min-w-0 flex-1 truncate text-sm font-bold text-white underline-offset-4 group-hover:underline">{b.name || b.username}</span>
                        <span className="font-mono text-xs tabular-nums text-[var(--text-dim)]">{fmt(b.builder_score)}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
              <Link href="/leaderboard" onClick={() => onTrack("landing_cv_rank_all")} className={textLink}>{t("cvRankAll")}</Link>
            </Door>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Door({ icon: Icon, name, title, body, children }: { icon: LucideIcon; name: string; title: ReactNode; body?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col p-6 sm:p-8">
      <p className={label}><Icon size={14} aria-hidden /> {name}</p>
      <h3 className="mt-4 text-xl font-bold leading-snug tracking-tight text-white">{title}</h3>
      {body && <p className="mt-2 text-sm leading-relaxed text-[var(--text-dim)]">{body}</p>}
      <div className="mt-auto pt-5">{children}</div>
    </div>
  );
}

function WinnerRow({ winners, fmt, onTrack }: { winners: WinnerHistoryItem[]; fmt: (n: number) => string; onTrack: Props["onTrack"] }) {
  const t = useTranslations("landing");
  const [current, ...rest] = winners;
  const past = rest.slice(0, 5);
  const week = current.week?.split("-W")[1];

  return (
    <div className="grid gap-6 border-b border-white/10 bg-white/[0.025] p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr] lg:items-center lg:gap-10">
      <Link
        href={`/${current.username}`}
        onClick={() => onTrack("landing_cv_winner_click", { username: current.username })}
        className="group flex min-w-0 items-center gap-5 rounded-2xl"
      >
        <Avatar src={current.image} username={current.username} name={current.name} size={72} showExcluded className="border-2 border-[var(--accent)]" />
        <span className="min-w-0">
          <span className={label}>
            <Trophy size={14} aria-hidden className="shrink-0" />
            <span>{t("cvWinnerLabel")}{week && <span className="tabular-nums text-[var(--text-muted)]"> · {t("cvWinnerWeek", { week: Number(week) })}</span>}</span>
          </span>
          <span className="mt-1.5 block truncate text-2xl font-bold tracking-tight text-white underline-offset-4 group-hover:underline">{current.name}</span>
          <span className="block truncate font-mono text-xs tabular-nums text-[var(--text-dim)]">@{current.username} · {t("wallScore", { score: fmt(current.builderScore) })}</span>
        </span>
      </Link>

      <div>
        <p className="text-sm leading-relaxed text-[var(--text-dim)]">{t("cvWinnerWhat")}</p>
        {past.length > 0 && (
          <Link href="/builders-de-la-semana" onClick={() => onTrack("landing_cv_hall_click")} className="group mt-2 inline-flex min-h-[44px] items-center gap-3 rounded-lg">
            <span className="flex" aria-hidden>
              {past.map((w, i) => (
                <Avatar key={w.username + w.week} src={w.image} username={w.username} name={w.name} size={28} className={`border-2 border-[var(--surface)] ${i > 0 ? "-ml-2" : ""}`} />
              ))}
            </span>
            <span className="text-sm font-semibold tabular-nums text-white underline-offset-4 group-hover:underline">{t("cvWinnerHall", { n: winners.length })}</span>
          </Link>
        )}
      </div>
    </div>
  );
}
