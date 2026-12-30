import { useTranslations } from "next-intl";
import { BadgeCheck } from "lucide-react";
import type { LbProfile } from "@/components/leaderboard/ranking";

/** Lo que acompaña al nombre: premio, Pro y "Vos". */
export function BuilderBadges({ profile, isMe }: { profile: LbProfile; isMe: boolean }) {
  const t = useTranslations("leaderboard");
  return (
    <>
      {profile.is_winner && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/badge/laurel-dark.png" alt={t("winnerBadge")} title={t("winnerBadge")} className="-ml-1 h-4 w-auto shrink-0" />
      )}
      {profile.pro_since && <BadgeCheck size={15} role="img" aria-label="Pro" className="shrink-0 text-[var(--accent)]" />}
      {isMe && (
        <span className="shrink-0 rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-black">{t("you")}</span>
      )}
    </>
  );
}
