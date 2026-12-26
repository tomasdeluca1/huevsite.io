"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, ChevronUp, Loader2, Rocket, Trophy, X } from "lucide-react";
import type { LaunchFeedItem } from "@/lib/launch-service";
import { weekLabel } from "@/lib/launch-week";
import { safeHref } from "@/lib/safe-url";

interface BuildWinnerData {
  week: string;
  currentWeek: string;
  launches: LaunchFeedItem[];
  winner: { projectLaunchId: string; userId: string } | null;
  recentWeeks: Array<{ week: string; hasWinner: boolean }>;
  winnersUnavailable: boolean;
}

function ProductIcon({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-black/40 text-[var(--text-muted)]">
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-7 w-7 object-contain" onError={() => setFailed(true)} />
      ) : (
        <Rocket size={16} />
      )}
    </div>
  );
}

/** Elegir o quitar el Build of the Week entre los lanzamientos de una semana. */
export function BuildOfTheWeekManager() {
  const [data, setData] = useState<BuildWinnerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (week?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/build-winner${week ? `?week=${week}` : ""}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setData(json);
    } catch (err) {
      setError((err instanceof Error && err.message) || "Error cargando los lanzamientos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (launchId: string, remove: boolean) => {
    if (!data) return;
    setSaving(launchId);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/build-winner${remove ? `?week=${data.week}` : ""}`,
        remove
          ? { method: "DELETE" }
          : {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ week: data.week, projectLaunchId: launchId }),
            },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? "Error al guardar el Build of the Week.");
        return;
      }
      await load(data.week);
    } catch {
      setError("Error de conexión.");
    } finally {
      setSaving(null);
    }
  };

  return (
    <section aria-labelledby="botw-build-title" className="mt-12 border-t border-[var(--border)] pt-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="section-label mb-1">// builders hunt</div>
          <h2 id="botw-build-title" className="text-2xl font-extrabold tracking-tight">Build of the Week</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Un lanzamiento por semana, ordenados por votos. El autor suma 1000 pts.
          </p>
        </div>
        {data && (
          <select
            aria-label="Semana"
            value={data.week}
            disabled={loading || !!saving}
            onChange={(e) => load(e.target.value)}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 font-mono text-sm outline-none focus:border-[var(--accent)]"
          >
            {data.recentWeeks.map(({ week, hasWinner }) => (
              <option key={week} value={week}>
                {week} · {weekLabel(week)}
                {hasWinner ? " 🏆" : ""}
                {week === data.currentWeek ? " (en curso)" : ""}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
          {error}
        </p>
      )}
      {data?.winnersUnavailable && (
        <p className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
          Falta aplicar la migración 20261226020000_build_of_the_week_winners.sql. Hasta entonces no se puede elegir.
        </p>
      )}

      {loading && !data ? (
        <div className="flex justify-center py-12">
          <Loader2 size={24} className="animate-spin text-[var(--accent)]" />
        </div>
      ) : data && data.launches.length === 0 ? (
        <p className="font-mono text-sm text-[var(--text-dim)]">No hubo lanzamientos en {data.week}.</p>
      ) : data ? (
        <ul className={`space-y-3 transition-opacity ${loading ? "opacity-50" : ""}`}>
          {data.launches.map((launch) => {
            const isWinner = data.winner?.projectLaunchId === launch.id;
            const href = safeHref(launch.link, "");
            return (
              <li
                key={launch.id}
                className={`flex flex-wrap items-center gap-4 rounded-2xl border bg-[var(--surface)] p-4 ${
                  isWinner ? "border-[var(--accent)]" : "border-[var(--border)]"
                }`}
              >
                <ProductIcon src={launch.faviconUrl} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-sm font-bold">
                    <span className="truncate">{launch.title}</span>
                    {href && (
                      <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${launch.title}`} className="shrink-0 text-[var(--text-muted)] hover:text-white">
                        <ArrowUpRight size={14} />
                      </a>
                    )}
                  </p>
                  <p className="truncate font-mono text-xs text-[var(--text-muted)]">@{launch.user.username}</p>
                </div>
                <span className="flex items-center gap-1 font-mono text-sm tabular-nums" aria-label={`${launch.upvoteCount} votos`}>
                  <ChevronUp size={14} className="text-[var(--accent)]" /> {launch.upvoteCount}
                </span>
                <button
                  type="button"
                  onClick={() => save(launch.id, isWinner)}
                  disabled={!!saving || loading || data.winnersUnavailable}
                  className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all disabled:opacity-50 ${
                    isWinner ? "border border-[var(--accent)] text-[var(--accent)]" : "bg-[var(--accent)] text-black"
                  }`}
                >
                  {saving === launch.id ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : isWinner ? (
                    <><X size={14} /> Quitar</>
                  ) : (
                    <><Trophy size={14} /> Elegir</>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
