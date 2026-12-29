// Resolve a crisp favicon URL for display. Scraped favicons are often a 16/32px
// `/favicon.ico`, which looks pixelated when rendered at 56–80px in the Builders
// Hunt card / project block. So: keep the stored icon when lib/brand-logo.ts
// already downloaded and measured it, or when its name says it's high-res
// (apple-touch / sized PNG); otherwise serve a 128px icon from Google's favicon
// service derived from the project's domain (works for existing launches with no
// re-scrape). Falls back to whatever we have.
const HIRES = /(apple-touch|touch-icon|180x180|192x192|256x256|512x512|-180|-192|-256|-512)/i;

const SCHEME = /^[a-z][a-z0-9+.-]*:(?!\d)/i; // "mailto:", "javascript:", but not "host:3000"
const PUBLIC_HOST = /^([a-z0-9_-]+\.)+[a-z][a-z0-9-]+$/i;

// How a logo chosen by lib/brand-logo.ts is recognized once stored: either our own
// copy in Storage, or the remote URL with its size in the fragment (never sent to
// the server that hosts it).
const STORED_LOGO = /\/storage\/v1\/object\/public\/assets\/(?:[^?#]+\/)?launch-logos\/[0-9a-f]+-(\d+)\.png$/i;
const LOGO_MARK = /#hv-logo=(\d+)$/;

export function markResolvedLogo(url: string, size: number): string {
  return `${url.replace(/#.*$/, "")}#hv-logo=${Math.round(size)}`;
}

/** Side in px of a logo that was already verified. 0 for any other icon. */
export function resolvedLogoSize(icon?: string | null): number {
  const match = STORED_LOGO.exec(icon || "") || LOGO_MARK.exec(icon || "");
  return match ? Number(match[1]) : 0;
}

export function isStoredLogo(icon?: string | null): boolean {
  return STORED_LOGO.test(icon || "");
}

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
  if (validIcon && (resolvedLogoSize(validIcon) > 0 || HIRES.test(validIcon))) return validIcon;
  const host = publicHost(link);
  return host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128` : validIcon;
}

const GOOGLE_ICON = /^https:\/\/www\.google\.com\/s2\/favicons\?/i;
const SITE_ICON_PATH = /\/(favicon|apple-touch-icon|icon)[^/]*$/i;

/**
 * true when we picked the icon, so a better one can replace it: none, Google's, one
 * resolved by lib/brand-logo.ts or the product site's own favicon file. Anything
 * else is treated as chosen by the builder and never overwritten.
 */
export function isAutomaticIcon(icon?: string | null, link?: string | null): boolean {
  const value = (icon || "").trim();
  if (!value || GOOGLE_ICON.test(value) || resolvedLogoSize(value) > 0) return true;
  const bare = (host: string | null) => host?.replace(/^www\./, "");
  const host = bare(publicHost(value));
  return !!host && host === bare(publicHost(link)) && SITE_ICON_PATH.test(new URL(value, "https://x.invalid").pathname);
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
