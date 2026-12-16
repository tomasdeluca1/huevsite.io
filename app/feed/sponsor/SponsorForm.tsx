"use client";

import { useEffect, useState, type FormEvent } from "react";
import { SPONSOR_LOGO_MAX_MB, sponsorLogoExceedsPixelLimit } from "@/lib/sponsor";

const checkoutPath = "/api/sponsor/checkout";

const errors: Record<string, string> = {
  sign_in: "Volvé a iniciar sesión con una cuenta verificada.",
  invalid: "Revisá la semana y los datos de tu empresa. Los links tienen que usar HTTPS.",
  unavailable: "La semana ya está reservada o tenés otro pago pendiente. Volvé a cargar la página o escribinos.",
  checkout_failed: "No pudimos abrir el pago. Escribinos antes de volver a intentar.",
  invalid_logo: `Elegí un PNG válido de hasta ${SPONSOR_LOGO_MAX_MB} MB o pegá la URL del logo.`,
  logo_too_large: "El PNG tiene demasiados píxeles. Reducí sus dimensiones a 4096 × 4096 px o menos y volvé a subirlo.",
  logo_upload_failed: "No pudimos subir el logo. Probá de nuevo o usá una URL.",
};

export function SponsorForm({ weeks }: { weeks: { value: string; label: string }[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [logoSource, setLogoSource] = useState<"url" | "file">("url");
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
      const form = new FormData(event.currentTarget);
      const file = form.get("logo_file");
      if (logoSource === "file") {
        const error = !(file instanceof File) || file.type !== "image/png" || file.size === 0 ||
          file.size > SPONSOR_LOGO_MAX_MB * 1024 * 1024
          ? "invalid_logo"
          : sponsorLogoExceedsPixelLimit(new DataView(await file.slice(0, 24).arrayBuffer())) ? "logo_too_large" : "";
        if (error) {
          setError(errors[error]);
          setBusy(false);
          return;
        }
      }
      const response = await fetch(checkoutPath, {
        method: "POST",
        ...(logoSource === "file"
          ? { headers: { "X-Sponsor-Upload": "1" }, body: form }
          : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(form)) }),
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
      <fieldset className="rounded-lg border border-white/15 px-3 pb-3">
        <legend className="px-1">Logo de la empresa</legend>
        <div className="my-2 flex flex-wrap gap-x-5 gap-y-2">
          <label className="flex items-center gap-2">
            <input type="radio" name="logo_source" value="url" checked={logoSource === "url"} onChange={() => setLogoSource("url")} />
            Pegar URL
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="logo_source" value="file" checked={logoSource === "file"} onChange={() => setLogoSource("file")} />
            Subir PNG
          </label>
        </div>
        <label className={logoSource === "url" ? "block" : "hidden"}>URL del logo
          <input name="logo_url" className={input} type="url" placeholder="https://" disabled={logoSource !== "url"} required maxLength={2048} />
        </label>
        <label className={logoSource === "file" ? "block" : "hidden"}>Archivo PNG (máx. {SPONSOR_LOGO_MAX_MB} MB)
          <input name="logo_file" className={input} type="file" accept="image/png,.png" disabled={logoSource !== "file"} required />
        </label>
      </fieldset>
      <label className="block">Mensaje corto<input name="tagline" className={input} required maxLength={160} /></label>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      <button type="submit" disabled={!hydrated || busy} className="btn btn-accent w-full disabled:opacity-60">
        {busy ? "Abriendo Lemon Squeezy…" : "Continuar al pago"}
      </button>
    </form>
  );
}
