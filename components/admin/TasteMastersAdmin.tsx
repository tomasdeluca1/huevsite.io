"use client";

import { useEffect, useState } from "react";

type Application = {
  id: string;
  user_id: string;
  pitch: string;
  status: string;
  created_at: string;
  profiles?: { username?: string; name?: string | null } | { username?: string; name?: string | null }[] | null;
};

function nameOf(application: Application): string {
  const profile = Array.isArray(application.profiles) ? application.profiles[0] : application.profiles;
  return profile?.name || profile?.username || application.user_id.slice(0, 8);
}

export function TasteMastersAdmin() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [schemaReady, setSchemaReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = () => {
    setLoading(true);
    fetch("/api/admin/taste-masters")
      .then((response) => response.json())
      .then((json) => {
        setSchemaReady(json.schemaReady !== false);
        setApplications(Array.isArray(json.applications) ? json.applications : []);
        if (json.error) setError(json.error);
      })
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const decide = async (applicationId: string, decision: "approve" | "reject") => {
    setError("");
    const response = await fetch("/api/admin/taste-masters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId, decision }),
    });
    const json = await response.json();
    if (!response.ok) {
      setError(json.error || "No se pudo guardar.");
      return;
    }
    load();
  };

  const pending = applications.filter((item) => item.status === "pending");
  const done = applications.filter((item) => item.status !== "pending");

  return (
    <div>
      <header className="mb-8">
        <div className="section-label mb-1">// comunidad</div>
        <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Taste Master</h1>
      </header>
      {!schemaReady && <p className="text-sm text-white/55">La migración todavía no está aplicada. Esta lista queda vacía hasta entonces.</p>}
      {error && <p className="mb-4 text-sm text-red-300">{error}</p>}
      {loading && applications.length === 0 ? <p className="text-sm text-white/40">Cargando…</p> : null}
      <section className="space-y-3">
        {pending.length === 0 && schemaReady && !loading && <p className="text-sm text-white/45">No hay postulaciones pendientes.</p>}
        {pending.map((item) => (
          <article key={item.id} className="rounded-2xl border border-white/10 p-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-bold">{nameOf(item)}</h2>
              <span className="font-mono text-[11px] text-white/35">{new Date(item.created_at).toLocaleDateString("es-AR")}</span>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-white/70">{item.pitch}</p>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => decide(item.id, "approve")} className="min-h-10 rounded-xl bg-[var(--accent)] px-4 text-sm font-extrabold text-black">Aprobar</button>
              <button type="button" onClick={() => decide(item.id, "reject")} className="min-h-10 rounded-xl border border-white/15 px-4 text-sm font-bold text-white/70">Rechazar</button>
            </div>
          </article>
        ))}
      </section>
      {done.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/35">Revisadas</h2>
          <ul className="space-y-2 text-sm text-white/55">
            {done.map((item) => (
              <li key={item.id}>{nameOf(item)} · {item.status === "approved" ? "aprobada" : "rechazada"}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
