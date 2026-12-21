"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function SuggestionActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<"apply" | "dismiss" | "undo" | null>(null);
  const [error, setError] = useState("");

  const run = async (action: "apply" | "dismiss" | "undo") => {
    if (action === "apply" && !window.confirm("Esto reemplaza el board público por esta sugerencia. Vas a poder deshacerlo. ¿Seguimos?")) return;
    if (action === "undo" && !window.confirm("Esto vuelve al board que tenías antes de aplicar. ¿Seguimos?")) return;
    setPending(action);
    setError("");
    try {
      const response = await fetch("/api/taste/suggestions/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const json = await response.json();
      if (!response.ok) {
        setError(json.error || "No se pudo completar.");
        return;
      }
      router.refresh();
    } catch {
      setError("No se pudo completar.");
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="mt-5 flex flex-wrap items-center gap-2">
      {status === "pending" && (
        <>
          <button type="button" disabled={pending !== null} onClick={() => run("apply")} className="min-h-11 rounded-xl bg-[var(--accent)] px-4 text-sm font-extrabold text-black disabled:opacity-50">
            {pending === "apply" ? "Aplicando" : "Aplicar"}
          </button>
          <button type="button" disabled={pending !== null} onClick={() => run("dismiss")} className="min-h-11 rounded-xl border border-white/15 px-4 text-sm font-bold text-white/75 disabled:opacity-50">
            {pending === "dismiss" ? "Descartando" : "Descartar"}
          </button>
        </>
      )}
      {status === "applied" && (
        <button type="button" disabled={pending !== null} onClick={() => run("undo")} className="min-h-11 rounded-xl border border-white/15 px-4 text-sm font-bold text-white/80 disabled:opacity-50">
          {pending === "undo" ? "Deshaciendo" : "Deshacer"}
        </button>
      )}
      {error && <p className="w-full text-sm text-red-300">{error}</p>}
    </div>
  );
}
