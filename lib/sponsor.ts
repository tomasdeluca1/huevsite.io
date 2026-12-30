import { addWeeks, currentLaunchWeek, launchWeekStart } from "@/lib/launch-week";
import { weeklySponsorUtm, withOutboundUtm, type WeeklySponsorPlacement } from "@/lib/outbound-utm";
import { safeHref } from "@/lib/safe-url";

export const SPONSOR_PRICE_USD = 50;
export const SPONSOR_CHECKOUT_MINUTES = 30;
export const SPONSOR_LOGO_MAX_MB = 4;
export const SPONSOR_LOGO_MAX_PIXELS = 4096 * 4096;

export function sponsorLogoExceedsPixelLimit(header: DataView) {
  // A PNG's first chunk (IHDR) stores width and height as big-endian integers.
  return header.byteLength >= 24 && header.getUint32(12) === 0x49484452 &&
    header.getUint32(16) * header.getUint32(20) > SPONSOR_LOGO_MAX_PIXELS;
}

export interface Sponsor {
  company_name: string;
  website_url: string;
  logo_url: string;
  tagline: string;
}

export function sponsorWeeks(now = new Date()) {
  const current = currentLaunchWeek(now);
  return Array.from({ length: 8 }, (_, i) => addWeeks(current, i + 1));
}

export function bookableSponsorWeek(value: unknown, now = new Date()) {
  return typeof value === "string" && sponsorWeeks(now).includes(value) ? launchWeekStart(value) : null;
}

export function sponsorUrl(value: unknown) {
  const link = safeHref(value, "");
  if (!link || link.length > 2048) return "";
  try {
    const url = new URL(link);
    if (url.protocol !== "https:" || url.username || url.password) return "";
    return url.href.length <= 2048 ? url.href : "";
  } catch {
    return "";
  }
}

/** Link al sitio del sponsor de la semana, con UTM. "" si la URL no es válida. */
export function weeklySponsorHref(sponsor: Pick<Sponsor, "website_url">, placement: WeeklySponsorPlacement) {
  return withOutboundUtm(sponsorUrl(sponsor.website_url), weeklySponsorUtm(placement), { fallback: "" });
}

export function parseSponsor(fields: Record<string, unknown>): Sponsor | null {
  const name = typeof fields.company_name === "string" ? fields.company_name.trim() : "";
  const tagline = typeof fields.tagline === "string" ? fields.tagline.trim() : "";
  const website = sponsorUrl(fields.website_url);
  const logo = sponsorUrl(fields.logo_url);
  if (!name || name.length > 80 || !tagline || tagline.length > 160 || !website || !logo) return null;
  if (/[\u0000-\u001f\u007f]/.test(name + tagline)) return null;
  return { company_name: name, tagline, website_url: website, logo_url: logo };
}

export function sponsorPlainText(sponsor: Sponsor) {
  return `Destacado de la semana: ${sponsor.company_name}\n${sponsor.tagline}\n${weeklySponsorHref(sponsor, "newsletter_weekly_sponsor")}`;
}
