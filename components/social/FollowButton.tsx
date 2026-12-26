"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { UserPlus, UserMinus } from "lucide-react";
import { HuevSpinner } from "@/components/ui/HuevLoader";

interface Props {
  profileId: string;
  initialIsFollowing: boolean;
  accentColor: string;
  onToggle?: (isFollowing: boolean) => void;
}

export function FollowButton({ profileId, initialIsFollowing, accentColor, onToggle }: Props) {
  const t = useTranslations('shared');
  const [isFollowing, setIsFollowing] = useState(initialIsFollowing);
  const [loading, setLoading] = useState(false);

  const toggle = async () => {
    setLoading(true);
    try {
      const willFollow = !isFollowing;
      const method = isFollowing ? "DELETE" : "POST";
      const res = await fetch("/api/social/follow", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ followingId: profileId }),
      });

      if (res.ok) {
        setIsFollowing(willFollow);
        onToggle?.(willFollow);
      } else if (res.status === 401) {
        const currentPath = window.location.pathname;
        window.location.href = `/login?next=${encodeURIComponent(currentPath)}`;
      } else {
        const data = await res.json();
        alert(data.error || t('follow.followError'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={toggle}
      disabled={loading}
      className="flex items-center gap-2 px-5 py-2.5 rounded-2xl font-bold text-sm transition-all border"
      style={
        isFollowing
          ? { borderColor: accentColor, color: accentColor, backgroundColor: `${accentColor}15` }
          : { backgroundColor: accentColor, color: "black", borderColor: "transparent" }
      }
    >
      {loading ? (
        <HuevSpinner size={15} />
      ) : isFollowing ? (
        <><UserMinus size={15} /> {t('follow.following')}</>
      ) : (
        <><UserPlus size={15} /> {t('follow.follow')}</>
      )}
    </button>
  );
}
