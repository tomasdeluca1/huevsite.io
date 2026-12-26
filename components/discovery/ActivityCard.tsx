"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { BadgeCheck, ChevronDown } from "lucide-react";
import { BuilderAvatar } from "@/components/discovery/BuilderAvatar";
import { CARD, FOCUS_RING } from "@/components/ui/classes";

type FeedT = ReturnType<typeof useTranslations>;

interface ActivityUser {
  id: string;
  username: string;
  name: string | null;
  image: string | null;
  accent_color: string;
  subscription_tier?: "free" | "pro";
  pro_since?: string | null;
}

export interface Activity {
  id: string;
  type: string;
  data: Record<string, string>;
  created_at: string;
  user: ActivityUser;
}

const ACTIVITY_LABELS: Record<string, (t: FeedT, data: Record<string, string>, username: string) => string> = {
  new_project: (t, data, u) => t("activityNewProject", { u, projectName: data.projectName ?? "" }),
  new_block: (t, data, u) => t("activityNewBlock", { u, blockType: data.blockType ?? "" }),
  milestone: (t, data, u) => t("activityMilestone", { u, value: data.value ?? "", metric: data.metric ?? "" }),
  new_follow: (t, data, u) => t("activityNewFollow", { u, target: data.targetUsername ?? t("someone") }),
  new_nomination: (t, data, u) => t("activityNewNomination", { u, target: data.targetUsername ?? t("someone") }),
  new_endorsement: (t, data, u) => t("activityNewEndorsement", { u, target: data.targetUsername ?? t("someone") }),
  pro_upgrade: (t, data, u) => t("activityProUpgrade", { u }),
  new_builder: (t, data, u) => t("activityNewBuilder", { u: data.username ?? u }),
  showcase_winner: (t, data, u) => t("activityShowcaseWinner", { u }),
  block_update: (t, data, u) => t("activityBlockUpdate", { u, blockType: data.blockType ?? t("contentFallback") }),
};

function timeAgo(date: string, nowLabel: string): string {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return nowLabel;
  if (mins < 60) return `${mins}m`;
  const hs = Math.floor(mins / 60);
  if (hs < 24) return `${hs}hs`;
  return `${Math.floor(hs / 24)}d`;
}

/** Lo que hizo un builder. Si hizo varias cosas seguidas, el resto se abre con un botón. */
export function ActivityCard({ group }: { group: Activity[] }) {
  const t = useTranslations("feed");
  const [expanded, setExpanded] = useState(false);
  const restId = useId();
  const [main, ...rest] = group;
  const { user } = main;
  const name = user.name ?? user.username;

  const label = (activity: Activity) => {
    const text = ACTIVITY_LABELS[activity.type]?.(t, activity.data, name) ?? t("activityFallback", { u: user.username });
    return text.replace(name, "").trim();
  };

  return (
    <li className={`${CARD} min-w-0 p-4`}>
      <div className="flex min-w-0 items-start gap-3">
        <BuilderAvatar name={name} image={user.image} accentColor={user.accent_color} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-baseline justify-between gap-3">
            <Link
              href={`/${user.username}?from=feed&return_to=/feed`}
              className={`-my-2.5 inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg text-[15px] font-extrabold tracking-tight text-white transition-colors hover:text-[var(--accent)] ${FOCUS_RING}`}
            >
              <span className="truncate">{name}</span>
              {(user.subscription_tier === "pro" || !!user.pro_since) && (
                <BadgeCheck size={15} aria-label="Pro" className="shrink-0 text-[var(--accent)]" />
              )}
            </Link>
            <time dateTime={main.created_at} className="shrink-0 text-xs tabular-nums text-white/60">
              {timeAgo(main.created_at, t("now"))}
            </time>
          </div>
          <p className="break-words text-pretty text-sm leading-snug text-white/75">{label(main)}</p>

          {rest.length > 0 && (
            <>
              <ul id={restId} hidden={!expanded} className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
                {rest.map((activity) => (
                  <li key={activity.id} className="flex items-baseline justify-between gap-3 text-[13px] text-white/70">
                    <span className="min-w-0 break-words">{label(activity)}</span>
                    <time dateTime={activity.created_at} className="shrink-0 text-xs tabular-nums text-white/60">
                      {timeAgo(activity.created_at, t("now"))}
                    </time>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={restId}
                onClick={() => setExpanded((open) => !open)}
                className={`-mb-3 inline-flex min-h-11 items-center gap-1 rounded-lg text-[13px] font-bold tabular-nums text-white/65 transition-colors hover:text-white ${FOCUS_RING}`}
              >
                {expanded ? t("showLess") : t("showMore", { count: rest.length })}
                <ChevronDown size={14} aria-hidden className={`transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} />
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
