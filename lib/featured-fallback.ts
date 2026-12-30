import type { Locale } from "@/lib/locale";
import type { Sponsor } from "@/lib/sponsor";

const FALLBACK_WEEK = "2026-W53";

const TAGLINES: Record<Locale, string> = {
  es: "¿Tu web parece hecha con IA? Medila gratis.",
  en: "Does your site look AI-made? Check it free.",
};

/**
 * Destacado puesto a mano para una sola semana, del lunes 2026-12-28 al lunes
 * 2027-01-04 (00:00 UTC, sin incluirlo). No es una reserva: solo lo usa GET
 * /api/launches cuando nadie pagó esa semana. Pasada la fecha se puede borrar.
 */
export function featuredFallback(week: string, locale: Locale): Sponsor | null {
  if (week !== FALLBACK_WEEK) return null;
  return {
    company_name: "Anti Web Slop",
    website_url: "https://antiwebslop.com/",
    // No icon.svg: cambia a negro con el sistema en modo claro y no se ve sobre nuestro fondo.
    logo_url: "https://antiwebslop.com/apple-icon.png",
    tagline: TAGLINES[locale],
  };
}
