"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { TasteMasterBadge } from "@/components/taste/TasteMasterBadge";

type Pending = {
  id: string;
  author: { username?: string; name?: string | null; image?: string | null; community_role?: string | null } | null;
};

export function PendingSuggestionBanner() {
  const t = useTranslations("dashboard.shell");
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    fetch("/api/taste/suggestions")
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => {
        const rows = Array.isArray(json?.suggestions) ? json.suggestions : [];
        const next = rows.find((row: { incoming?: boolean; status?: string }) => row.incoming && row.status === "pending");
        if (next) setPending(next);
      })
      .catch(() => undefined);
  }, []);

  if (!pending) return null;
  const name = pending.author?.name || pending.author?.username || "Taste Master";

  return (
    <section className="flex flex-col gap-3 rounded-3xl border border-[var(--accent)]/30 bg-[var(--accent)]/10 p-4 sm:flex-row sm:items-center">
      {pending.author?.image ? (
        <img src={pending.author.image} alt="" className="h-12 w-12 rounded-2xl object-cover" />
      ) : (
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-black/30 text-lg font-bold">{name.charAt(0).toUpperCase()}</span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-white">{t("pendingSuggestion", { name })}</p>
        <div className="mt-1">
          <TasteMasterBadge size="sm" />
        </div>
      </div>
      <Link href={`/sugerencias/${pending.id}`} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-sm font-extrabold text-black">
        {t("pendingSuggestionCta")}
      </Link>
    </section>
  );
}
