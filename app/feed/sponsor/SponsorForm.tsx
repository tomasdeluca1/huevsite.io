"use client";

import { useEffect, useState, type FormEvent } from "react";

const checkoutPath = "/api/sponsor/checkout";

const errors: Record<string, string> = {
  sign_in: "Volvé a iniciar sesión con una cuenta verificada.",
  invalid: "Revisá la semana y los datos de tu empresa. Los links tienen que usar HTTPS.",
  unavailable: "La semana ya está reservada o tenés otro pago pendiente. Volvé a cargar la página o escribinos.",
  checkout_failed: "No pudimos abrir el pago. Escribinos antes de volver a intentar.",
};

export function SponsorForm({ weeks }: { weeks: { value: string; label: string }[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const input = "mt-1 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white";

  useEffect(() => {
    setHydrated(true);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(checkoutPath, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      const data = await response.json();
      if (response.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      setError(errors[data.error] || "No se pudo iniciar la reserva.");
    } catch {
      setError("No se pudo iniciar la reserva. Escribinos si ya empezaste el pago.");
    }
    setBusy(false);
  }

  return (
    <form method="post" action={checkoutPath} onSubmit={submit} className="mt-6 space-y-3 text-sm">
      <label className="block">Semana<select name="week" className={input} required>
        {weeks.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label className="block">Nombre de la empresa<input name="company_name" className={input} required maxLength={80} /></label>
      <label className="block">Sitio web<input name="website_url" className={input} type="url" placeholder="https://" required maxLength={2048} /></label>
      <label className="block">URL del logo<input name="logo_url" className={input} type="url" placeholder="https://" required maxLength={2048} /></label>
      <label className="block">Mensaje corto<input name="tagline" className={input} required maxLength={160} /></label>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      <button type="submit" disabled={!hydrated || busy} className="btn btn-accent w-full disabled:opacity-60">
        {busy ? "Abriendo Lemon Squeezy…" : "Continuar al pago"}
      </button>
    </form>
  );
}
