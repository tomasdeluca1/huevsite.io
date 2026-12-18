"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Application = { id: string; pitch: string; status: string; created_at: string } | null;

export function TasteApplyForm() {
  const [loading, setLoading] = useState(true);
  const [schemaReady, setSchemaReady] = useState(true);
  const [role, setRole] = useState<string | null>(null);
  const [application, setApplication] = useState<Application>(null);
  const [pitch, setPitch] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetch("/api/taste/applications")
      .then(async (response) => {
        if (response.status === 401) {
          window.location.href = "/login?next=/taste-master";
          return null;
        }
        return response.json();
      })
      .then((json) => {
        if (!json) return;
        setSchemaReady(json.schemaReady !== false);
        setRole(json.role ?? null);
        setApplication(json.application ?? null);
        if (json.application?.pitch) setPitch(json.application.pitch);
      })
      .finally(() => setLoading(false));
  }, []);

  const submit = async () => {
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/taste/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pitch }),
      });
      const json = await response.json();
      if (!response.ok) {
        setError(json.error || "No se pudo enviar.");
        return;
      }
      setApplication({ id: json.id, pitch, status: "pending", created_at: new Date().toISOString() });
    } catch {
      setError("No se pudo enviar.");
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="mx-auto min-h-screen max-w-xl px-4 py-12 text-white">
      <Link href="/dashboard" className="text-sm text-white/45 hover:text-white">← Dashboard</Link>
      <p className="mt-8 text-sm text-white/45">Comunidad</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight md:text-4xl">Taste Master</h1>
      <p className="mt-3 text-sm leading-relaxed text-white/55">
        Un Taste Master propone otra estructura para el huevsite de alguien. No lo edita: la persona la ve, y decide si la aplica.
      </p>

      {loading ? <p className="mt-8 text-sm text-white/40">Cargando…</p> : null}

      {!loading && !schemaReady && (
        <p className="mt-8 rounded-2xl border border-white/10 px-4 py-3 text-sm text-white/60">
          La postulación todavía no está activa. Cuando la base esté al día, vas a poder enviarla desde acá.
        </p>
      )}

      {!loading && schemaReady && role === "taste_master" && (
        <p className="mt-8 text-sm text-white/70">
          Ya estás aprobado. Entrá al perfil de otro builder y usá <span className="text-white">Sugerir estructura</span>.
        </p>
      )}

      {!loading && schemaReady && role !== "taste_master" && application?.status === "pending" && (
        <div className="mt-8 rounded-2xl border border-white/10 p-4">
          <p className="text-sm font-bold text-[var(--accent)]">En revisión</p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-white/70">{application.pitch}</p>
        </div>
      )}

      {!loading && schemaReady && role !== "taste_master" && application?.status === "rejected" && (
        <p className="mt-8 text-sm text-white/55">La última postulación no pasó. Podés mandar otra.</p>
      )}

      {!loading && schemaReady && role !== "taste_master" && application?.status !== "pending" && (
        <div className="mt-8 space-y-3">
          <label className="block text-sm text-white/55">
            Por qué vos
            <textarea
              value={pitch}
              onChange={(event) => setPitch(event.target.value)}
              maxLength={800}
              className="mt-2 h-36 w-full resize-none rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 text-sm text-white outline-none focus:border-[var(--accent)]"
              placeholder="Qué mirás cuando un huevsite está bien armado."
            />
          </label>
          {error && <p className="text-sm text-red-300">{error}</p>}
          <button type="button" onClick={submit} disabled={sending} className="inline-flex min-h-12 items-center rounded-xl bg-[var(--accent)] px-5 text-sm font-extrabold text-black disabled:opacity-50">
            {sending ? "Enviando" : "Postularme"}
          </button>
        </div>
      )}
    </main>
  );
}
