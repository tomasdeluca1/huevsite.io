import { attributionToQuery, type CheckoutAttribution } from "@/lib/checkout-attribution";
import { safeInternalPath } from "@/lib/safe-url";

/** Precio Pro Fundador: anual, renovación automática, solo por link privado. */
export const PRO_FUNDADOR_AMOUNT_USD = 29;
export const PRO_FUNDADOR_CURRENCY = "USD";
export const PRO_FUNDADOR_PLAN_INTERNAL_ID = "huevsite_pro_fundador_yearly";
export const PRO_FUNDADOR_OFFER = "pro_fundador";

/** Cierre inclusive: 15/02/2027 23:59:59.999 ART (UTC-3, sin horario de verano). */
export const PRO_FUNDADOR_ENDS_AT_MS = Date.parse("2027-02-16T02:59:59.999Z");

export const PERSONAL_SUMMARY_EXPERIMENT_START_MS = Date.parse("2027-01-15T03:00:00.000Z");
export const PERSONAL_SUMMARY_EXPERIMENT_END_MS = PRO_FUNDADOR_ENDS_AT_MS;

/** Primer envío y recordatorio: el bloque de oferta solo sale esos días (ART). */
export const PERSONAL_SUMMARY_OFFER_DATES = new Set(["2027-01-15", "2027-02-05"]);

export const PERSONAL_SUMMARY_UTM = {
  utm_source: "resumen_semanal",
  utm_medium: "email",
  utm_campaign: "experimento_pro_fundador",
} as const;

export function isProFundadorOfferOpen(now = new Date()): boolean {
  return now.getTime() <= PRO_FUNDADOR_ENDS_AT_MS;
}

export function isPersonalSummaryWindowOpen(now = new Date()): boolean {
  const t = now.getTime();
  return t >= PERSONAL_SUMMARY_EXPERIMENT_START_MS && t <= PERSONAL_SUMMARY_EXPERIMENT_END_MS;
}

/** Fecha calendario en Buenos Aires, YYYY-MM-DD. */
export function artDateKey(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function shouldIncludeProFundadorOffer(now: Date, isPaidPro: boolean): boolean {
  if (isPaidPro) return false;
  if (!isProFundadorOfferOpen(now)) return false;
  return PERSONAL_SUMMARY_OFFER_DATES.has(artDateKey(now));
}

export function proFundadorCheckoutPath(attribution?: CheckoutAttribution | null): string {
  const params = new URLSearchParams(attributionToQuery(attribution));
  const query = params.toString();
  return query ? `/api/checkout/pro-fundador?${query}` : "/api/checkout/pro-fundador";
}

export function proFundadorCheckoutLoginPath(attribution?: CheckoutAttribution | null): string {
  const next = safeInternalPath(proFundadorCheckoutPath(attribution), "/api/checkout/pro-fundador");
  return `/login?${new URLSearchParams({ next })}`;
}

export function proFundadorCheckoutUrl(siteUrl: string, content = "oferta"): string {
  const url = new URL("/api/checkout/pro-fundador", siteUrl);
  url.searchParams.set("utm_source", PERSONAL_SUMMARY_UTM.utm_source);
  url.searchParams.set("utm_medium", PERSONAL_SUMMARY_UTM.utm_medium);
  url.searchParams.set("utm_campaign", PERSONAL_SUMMARY_UTM.utm_campaign);
  url.searchParams.set("utm_content", content);
  return url.toString();
}

export function withPersonalSummaryUtm(siteUrl: string, path: string, content: string): string {
  const url = new URL(path, siteUrl);
  url.searchParams.set("utm_source", PERSONAL_SUMMARY_UTM.utm_source);
  url.searchParams.set("utm_medium", PERSONAL_SUMMARY_UTM.utm_medium);
  url.searchParams.set("utm_campaign", PERSONAL_SUMMARY_UTM.utm_campaign);
  url.searchParams.set("utm_content", content);
  return url.toString();
}
