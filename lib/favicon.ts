// Resolve a crisp favicon URL for display. Scraped favicons are often a 16/32px
// `/favicon.ico`, which looks pixelated when rendered at 56–80px in the Builders
// Hunt card / project block. So: keep the scraped icon only when it's clearly
// high-res (apple-touch / sized PNG); otherwise serve a 128px icon from Google's
// favicon service derived from the project's domain (works for existing launches
// with no re-scrape). Falls back to whatever we have.
const HIRES = /(apple-touch|touch-icon|180x180|192x192|256x256|512x512|-180|-192|-256|-512)/i;

const SCHEME = /^[a-z][a-z0-9+.-]*:(?!\d)/i; // "mailto:", "javascript:", but not "host:3000"
const PUBLIC_HOST = /^([a-z0-9_-]+\.)+[a-z][a-z0-9-]+$/i;

/** Public hostname of an http(s) link ("https://" optional), or null when it isn't one. */
function publicHost(value?: string | null): string | null {
  const raw = (value || "").trim();
  if (!raw) return null;
  const hasHttp = /^https?:\/\//i.test(raw);
  if (!hasHttp && SCHEME.test(raw)) return null;
  try {
    const { hostname } = new URL(hasHttp ? raw : `https://${raw}`);
    return PUBLIC_HOST.test(hostname) ? hostname : null;
  } catch {
    return null;
  }
}

export function hiResFaviconUrl(link?: string | null, scraped?: string | null): string {
  const icon = (scraped || "").trim();
  const validIcon = /^https?:\/\//i.test(icon) && publicHost(icon) ? icon : "";
  if (validIcon && HIRES.test(validIcon)) return validIcon;
  const host = publicHost(link);
  return host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128` : validIcon;
}

type ProjectIcon = { link?: string | null; faviconUrl?: string | null };

/**
 * faviconUrl to store when a project is saved. An icon the builder set stays as is;
 * it's resolved from the link when missing, or when the link moved to another
 * domain and the stored icon still belongs to the previous one.
 */
export function faviconToPersist(next: ProjectIcon, previous?: ProjectIcon): string {
  const current = (next.faviconUrl || "").trim();
  const movedDomain =
    !!previous && !!publicHost(next.link) && publicHost(next.link) !== publicHost(previous.link);
  const isStale = movedDomain && current === (previous?.faviconUrl || "").trim();
  return current && !isStale ? current : hiResFaviconUrl(next.link);
}
